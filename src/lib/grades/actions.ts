"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { grades } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { formatAuditDate, recordAdminChange } from "@/lib/audit/admin-audit";

// numeric din Postgres vine ca „9.00" → „9", „8.50" → „8.5".
function formatGrade(value: string): string {
  return String(Number(value));
}

export type GradeFormState = { error: string } | null;

export async function addGrade(
  studentId: number,
  _prevState: GradeFormState,
  formData: FormData
): Promise<GradeFormState> {
  const session = await requireAdmin();

  const subject = String(formData.get("subject") ?? "").trim();
  const grade = String(formData.get("grade") ?? "").trim();
  const gradedAt = String(formData.get("gradedAt") ?? "").trim();

  const gradeNumber = Number(grade);
  if (!subject) {
    return { error: "Disciplina este obligatorie." };
  }
  if (!grade || Number.isNaN(gradeNumber) || gradeNumber < 1 || gradeNumber > 10) {
    return { error: "Nota trebuie să fie între 1 și 10." };
  }
  if (!gradedAt) {
    return { error: "Data este obligatorie." };
  }

  await db.transaction(async (tx) => {
    await tx.insert(grades).values({ studentId, subject, grade, gradedAt });
    await recordAdminChange(tx, session, {
      action: "grade.add",
      studentId,
      summary: `Nota adaugata: ${subject} — ${formatGrade(grade)} (${formatAuditDate(gradedAt)})`,
      details: { subject, grade: formatGrade(grade), gradedAt },
    });
  });

  revalidatePath(`/admin/studenti/${studentId}/note`);
  return null;
}

export async function updateGrade(
  gradeId: number,
  studentId: number,
  _prevState: GradeFormState,
  formData: FormData
): Promise<GradeFormState> {
  const session = await requireAdmin();

  const subject = String(formData.get("subject") ?? "").trim();
  const grade = String(formData.get("grade") ?? "").trim();
  const gradedAt = String(formData.get("gradedAt") ?? "").trim();

  const gradeNumber = Number(grade);
  if (!subject) {
    return { error: "Disciplina este obligatorie." };
  }
  if (!grade || Number.isNaN(gradeNumber) || gradeNumber < 1 || gradeNumber > 10) {
    return { error: "Nota trebuie să fie între 1 și 10." };
  }
  if (!gradedAt) {
    return { error: "Data este obligatorie." };
  }

  await db.transaction(async (tx) => {
    const [previous] = await tx
      .select({ subject: grades.subject, grade: grades.grade, gradedAt: grades.gradedAt })
      .from(grades)
      .where(and(eq(grades.id, gradeId), eq(grades.studentId, studentId)))
      .limit(1)
      .for("update");
    if (!previous) return;

    await tx
      .update(grades)
      .set({ subject, grade, gradedAt })
      .where(and(eq(grades.id, gradeId), eq(grades.studentId, studentId)));

    const before = { subject: previous.subject, grade: formatGrade(previous.grade), gradedAt: previous.gradedAt };
    const after = { subject, grade: formatGrade(grade), gradedAt };
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    await recordAdminChange(tx, session, {
      action: "grade.update",
      studentId,
      summary: `Nota modificata: ${before.subject} ${before.grade} (${formatAuditDate(before.gradedAt)}) → ${after.subject} ${after.grade} (${formatAuditDate(after.gradedAt)})`,
      details: { gradeId, from: before, to: after },
    });
  });

  revalidatePath(`/admin/studenti/${studentId}/note`);
  return null;
}

export async function deleteGrade(gradeId: number, studentId: number): Promise<void> {
  const session = await requireAdmin();

  await db.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(grades)
      .where(and(eq(grades.id, gradeId), eq(grades.studentId, studentId)))
      .returning({ subject: grades.subject, grade: grades.grade, gradedAt: grades.gradedAt });
    if (!deleted) return;

    await recordAdminChange(tx, session, {
      action: "grade.delete",
      studentId,
      summary: `Nota stearsa: ${deleted.subject} — ${formatGrade(deleted.grade)} (${formatAuditDate(deleted.gradedAt)})`,
      details: { gradeId, subject: deleted.subject, grade: formatGrade(deleted.grade), gradedAt: deleted.gradedAt },
    });
  });

  revalidatePath(`/admin/studenti/${studentId}/note`);
}
