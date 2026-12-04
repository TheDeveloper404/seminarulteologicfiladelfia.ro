"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { graduationDocuments, students } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { formatAuditDate, recordAdminChange } from "@/lib/audit/admin-audit";
import { generateGraduationPdf, type GraduationDocumentType } from "./generate";
import { deleteGeneratedDocumentFile, saveGeneratedDocument } from "./storage";

export type GenerateDocumentState = { error: string } | { ok: true } | null;

export async function generateGraduationDocument(
  studentId: number,
  _prevState: GenerateDocumentState,
  formData: FormData
): Promise<GenerateDocumentState> {
  const session = await requireAdmin();

  const type = formData.get("type");
  const issueDateInput = String(formData.get("issueDate") ?? "").trim();

  if (type !== "diploma" && type !== "certificat") {
    return { error: "Tip de document invalid." };
  }
  if (!issueDateInput || Number.isNaN(Date.parse(issueDateInput))) {
    return { error: "Data eliberării nu este validă." };
  }

  const [student] = await db
    .select()
    .from(students)
    .where(eq(students.id, studentId))
    .limit(1);

  if (!student) {
    return { error: "Studentul nu a fost găsit." };
  }
  if (student.isHistoricalImport) {
    return { error: "Rândurile istorice importate nu pot primi diplomă/certificat generat." };
  }

  // „Nr. …/dată” de pe document e numărul matricol din registru — nu se mai introduce de mână.
  if (student.matricolNumber === null) {
    return {
      error:
        "Studentul nu are număr matricol. Completează-l din „Editează” înainte de a genera documentul.",
    };
  }
  const issueNumber = String(student.matricolNumber);

  const issueDate = new Date(issueDateInput);
  const pdfBytes = await generateGraduationPdf({
    student,
    type: type as GraduationDocumentType,
    issueNumber,
    issueDate,
  });

  const filePath = await saveGeneratedDocument(pdfBytes);

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx.insert(graduationDocuments).values({
        studentId,
        type: type as GraduationDocumentType,
        issueNumber,
        issueDate: issueDateInput,
        filePath,
      }).returning({ id: graduationDocuments.id });
      await recordAdminChange(tx, session, {
        action: "document.generate",
        studentId,
        summary: `${type === "diploma" ? "Diploma generata" : "Certificat generat"}: nr. ${issueNumber} din ${formatAuditDate(issueDateInput)}`,
        details: { documentId: created.id, type, issueNumber, issueDate: issueDateInput },
      });
    });
  } catch (error) {
    // Randul (si intrarea din istoric) s-a anulat: PDF-ul scris deja ramanea orfan pe disc.
    await deleteGeneratedDocumentFile(filePath).catch(() => undefined);
    throw error;
  }

  revalidatePath("/admin/absolventi");
  return { ok: true };
}

export async function deleteGraduationDocument(documentId: number): Promise<void> {
  const session = await requireAdmin();

  const [document] = await db
    .select({
      filePath: graduationDocuments.filePath,
      studentId: graduationDocuments.studentId,
      type: graduationDocuments.type,
      issueNumber: graduationDocuments.issueNumber,
      issueDate: graduationDocuments.issueDate,
    })
    .from(graduationDocuments)
    .where(eq(graduationDocuments.id, documentId))
    .limit(1);

  if (!document) return;

  const deleted = await db.transaction(async (tx) => {
    // Doua stergeri concurente: doar cea care chiar sterge randul scrie in istoric.
    const rows = await tx.delete(graduationDocuments).where(eq(graduationDocuments.id, documentId))
      .returning({ id: graduationDocuments.id });
    if (rows.length === 0) return false;
    await recordAdminChange(tx, session, {
      action: "document.delete",
      studentId: document.studentId,
      summary: `${document.type === "diploma" ? "Diploma stearsa" : "Certificat sters"}: nr. ${document.issueNumber} din ${formatAuditDate(document.issueDate)}`,
      details: { documentId, type: document.type, issueNumber: document.issueNumber, issueDate: document.issueDate },
    });
    return true;
  });
  if (deleted) await deleteGeneratedDocumentFile(document.filePath);

  revalidatePath("/admin/absolventi");
}
