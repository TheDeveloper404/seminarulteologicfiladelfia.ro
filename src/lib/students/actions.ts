"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { graduationDocuments, sessions, students } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { recordAdminChange } from "@/lib/audit/admin-audit";
import { deleteGeneratedDocumentFile } from "@/lib/documents/storage";
import { addNewStudentToTuition } from "@/lib/tuition/enroll";
import { describeStudentChanges } from "./audit-diff";
import { generateUniquePublicId } from "./generate-public-id";
import {
  isMatricolConflict,
  NEXT_MATRICOL_SQL,
  parseMatricolInput,
  withMatricolRetry,
} from "./matricol";

export type StudentFormState = { error: string } | null;

export async function createStudent(
  _prevState: StudentFormState,
  formData: FormData
): Promise<StudentFormState> {
  const session = await requireAdmin();

  const fullName = String(formData.get("fullName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const enrollmentYear = Number(formData.get("enrollmentYear"));
  const studyYear = formData.get("studyYear") === "2" ? 2 : 1;

  if (!fullName) {
    return { error: "Numele complet este obligatoriu." };
  }
  if (!Number.isInteger(enrollmentYear) || enrollmentYear < 2000) {
    return { error: "Anul de înscriere nu este valid." };
  }

  const publicId = await generateUniquePublicId();

  // Numărul matricol se atribuie automat: următorul după cel mai mare existent.
  await withMatricolRetry(() =>
    db.transaction(async (tx) => {
      const [created] = await tx.insert(students).values({
        publicId,
        matricolNumber: NEXT_MATRICOL_SQL,
        fullName,
        phone: phone || null,
        email: email || null,
        enrollmentYear,
        studyYear,
      }).returning({ id: students.id, matricolNumber: students.matricolNumber });
      await addNewStudentToTuition(tx, created.id);
      await recordAdminChange(tx, session, {
        action: "student.create",
        studentId: created.id,
        summary: `Student adaugat (nr. matricol ${created.matricolNumber}, anul ${studyYear}, inscris ${enrollmentYear})`,
        details: { matricolNumber: created.matricolNumber, studyYear, enrollmentYear },
      });
    })
  );

  revalidatePath("/admin/studenti");
  redirect("/admin/studenti");
}

export async function updateStudent(
  studentId: number,
  _prevState: StudentFormState,
  formData: FormData
): Promise<StudentFormState> {
  const session = await requireAdmin();

  const fullName = String(formData.get("fullName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const enrollmentYear = Number(formData.get("enrollmentYear"));
  const studyYear = formData.get("studyYear") === "2" ? 2 : 1;
  const graduated = formData.get("graduated") === "on";
  const graduatedAtInput = String(formData.get("graduatedAt") ?? "").trim();
  const birthDateInput = String(formData.get("birthDate") ?? "").trim();
  const birthLocality = String(formData.get("birthLocality") ?? "").trim();
  const birthCounty = String(formData.get("birthCounty") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const baptismDateInput = String(formData.get("baptismDate") ?? "").trim();
  const homeChurch = String(formData.get("homeChurch") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const matricol = parseMatricolInput(String(formData.get("matricolNumber") ?? ""));

  if (!fullName) {
    return { error: "Numele complet este obligatoriu." };
  }
  if (!Number.isInteger(enrollmentYear) || enrollmentYear < 2000) {
    return { error: "Anul de înscriere nu este valid." };
  }
  if (!matricol.ok) {
    return { error: "Numărul matricol trebuie să fie un număr întreg pozitiv." };
  }
  if (graduatedAtInput && Number.isNaN(Date.parse(graduatedAtInput))) {
    return { error: "Data absolvirii nu este validă." };
  }
  if (birthDateInput && Number.isNaN(Date.parse(birthDateInput))) {
    return { error: "Data nașterii nu este validă." };
  }
  if (baptismDateInput && Number.isNaN(Date.parse(baptismDateInput))) {
    return { error: "Data botezului nu este validă." };
  }

  // Dacă adminul a completat manual data absolvirii, o folosim pe aceea (poate fi în trecut,
  // pentru studenți absolviți deja înainte de portal); altfel, la prima bifare, folosim azi.
  const graduatedAt = graduated
    ? graduatedAtInput
      ? new Date(graduatedAtInput)
      : new Date()
    : null;

  const values = {
    matricolNumber: matricol.value,
    fullName,
    phone: phone || null,
    email: email || null,
    enrollmentYear,
    studyYear,
    graduated,
    graduatedAt,
    birthDate: birthDateInput || null,
    birthLocality: birthLocality || null,
    birthCounty: birthCounty || null,
    address: address || null,
    baptismDate: baptismDateInput || null,
    homeChurch: homeChurch || null,
    notes: notes || null,
  };

  try {
    await db.transaction(async (tx) => {
      const [previous] = await tx
        .select()
        .from(students)
        .where(eq(students.id, studentId))
        .limit(1)
        .for("update");

      if (!previous) return;
      await tx.update(students).set(values).where(eq(students.id, studentId));

      const change = describeStudentChanges(previous, values);
      if (!change) return;
      await recordAdminChange(tx, session, {
        action: "student.update",
        studentId,
        summary: change.summary,
        details: change.details,
      });
    });
  } catch (error) {
    if (isMatricolConflict(error)) {
      return { error: `Numărul matricol ${matricol.value} este deja atribuit altui student.` };
    }
    throw error;
  }

  if (graduated) {
    // Taie orice sesiune de portal deja activă a studentului — nu mai are acces din momentul
    // absolvirii, chiar dacă era logat cu câteva minute înainte.
    await db
      .delete(sessions)
      .where(and(eq(sessions.role, "student"), eq(sessions.studentId, studentId)));
  }

  revalidatePath("/admin/studenti");
  revalidatePath("/admin/absolventi");
  // Un absolvent nu mai apare în lista de studenți activi — dacă editarea l-a lăsat (sau l-a
  // făcut) absolvent, salvarea trebuie să te ducă înapoi la /admin/absolventi, nu la o listă
  // unde nu se mai regăsește.
  redirect(graduated ? "/admin/absolventi" : "/admin/studenti");
}

export async function deleteStudent(studentId: number): Promise<void> {
  const session = await requireAdmin();

  // Cascada din schema (graduation_documents.student_id ON DELETE CASCADE) șterge rândurile din
  // DB, dar nu și fișierele PDF de pe disc — trebuie șterse explicit înainte, la fel ca în
  // deleteGraduationDocument.
  const documents = await db
    .select({ filePath: graduationDocuments.filePath })
    .from(graduationDocuments)
    .where(eq(graduationDocuments.studentId, studentId));

  await db.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(students)
      .where(eq(students.id, studentId))
      .returning({ matricolNumber: students.matricolNumber, graduated: students.graduated });
    if (!deleted) return;

    await recordAdminChange(tx, session, {
      action: "student.delete",
      studentId,
      summary: `${deleted.graduated ? "Absolvent" : "Student"} sters (nr. matricol ${deleted.matricolNumber ?? "—"}), cu notele, prezenta si taxele lui`,
      details: { matricolNumber: deleted.matricolNumber },
    });
  });

  await Promise.all(documents.map((doc) => deleteGeneratedDocumentFile(doc.filePath)));

  revalidatePath("/admin/studenti");
  revalidatePath("/admin/absolventi");
  redirect("/admin/studenti");
}
