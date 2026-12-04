import { requireAdmin } from "@/lib/auth/require-admin";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { attendance, students } from "@/db/schema";
import { attendanceRateFromCounts, formatAttendanceRate } from "@/lib/attendance/stats";
import { StudentForm } from "../student-form";
import { DeleteStudentButton } from "../delete-student-button";
import { PageHeader } from "@/components/app-shell/page-header";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Editează student",
  robots: { index: false, follow: false },
};

export default async function EditStudentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const studentId = Number(id);

  if (!Number.isInteger(studentId)) {
    notFound();
  }

  const [student] = await db
    .select()
    .from(students)
    .where(eq(students.id, studentId))
    .limit(1);

  if (!student) {
    notFound();
  }

  const [counts] = await db
    .select({
      total: count(),
      present: sql<number>`count(*) filter (where ${attendance.present})`.mapWith(Number),
    })
    .from(attendance)
    .where(eq(attendance.studentId, student.id));
  const rate = attendanceRateFromCounts(counts.present, counts.total);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Editează student"
        description={`Prezență totală: ${formatAttendanceRate(rate)}${rate.total > 0 ? " sesiuni marcate" : ""}`}
        action={<DeleteStudentButton studentId={student.id} studentName={student.fullName} />}
      />
      <Card className="mt-4">
        <CardContent className="py-3">
          <StudentForm mode="edit" student={student} />
        </CardContent>
      </Card>
    </div>
  );
}
