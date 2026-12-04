"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { attendance, students } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { formatAuditDate, recordAdminChange } from "@/lib/audit/admin-audit";
import { isValidSessionDate } from "./session-date";

export async function setAttendance(
  studentId: number,
  sessionDate: string,
  present: boolean
): Promise<void> {
  const session = await requireAdmin();

  if (!isValidSessionDate(sessionDate)) {
    throw new Error("Format de dată invalid.");
  }

  await db.transaction(async (tx) => {
    // Randul de prezenta poate sa nu existe inca (FOR UPDATE nu blocheaza nimic atunci): blocam randul
    // studentului, ca doua marcari simultane pe acelasi student sa se faca pe rand si istoricul sa
    // arate corect valoarea veche. `no key update` nu blocheaza insert-urile care il refera prin FK.
    await tx.select({ id: students.id }).from(students).where(eq(students.id, studentId)).for("no key update");
    const [previous] = await tx
      .select({ present: attendance.present })
      .from(attendance)
      .where(and(eq(attendance.studentId, studentId), eq(attendance.sessionDate, sessionDate)))
      .limit(1)
      .for("update");

    await tx.insert(attendance).values({ studentId, sessionDate, present })
      .onConflictDoUpdate({
        target: [attendance.studentId, attendance.sessionDate],
        set: { present },
      });

    // Un click care nu schimba nimic nu umple istoricul.
    if (previous?.present === present) return;
    await recordAdminChange(tx, session, {
      action: "attendance.set",
      studentId,
      summary: `Prezenta ${formatAuditDate(sessionDate)}: ${present ? "prezent" : "absent"}`,
      details: { sessionDate, from: previous?.present ?? null, to: present },
    });
  });

  revalidatePath("/admin/studenti");
}
