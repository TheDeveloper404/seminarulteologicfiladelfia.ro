import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLog, students } from "@/db/schema";

export const AUDIT_PAGE_SIZE = 50;

// `?pagina=` vine din URL: orice nu e un intreg pozitiv rezonabil → pagina 1.
export function parseAuditPage(value: string | undefined): number {
  if (!value || !/^\d{1,6}$/.test(value)) return 1;
  const page = Number(value);
  return page >= 1 ? page : 1;
}

const CATEGORY_LABELS: Record<string, string> = {
  attendance: "Prezenta",
  grade: "Note",
  tuition: "Taxe",
  student: "Studenti",
  material: "Materiale",
  document: "Documente",
  gallery: "Galerie",
};

export function auditCategoryLabel(action: string): string {
  return CATEGORY_LABELS[action.split(".")[0]] ?? action;
}

// Data si ora in fusul seminarului, indiferent de fusul serverului.
export function formatAuditTimestamp(value: Date): string {
  return new Intl.DateTimeFormat("ro-RO", {
    timeZone: "Europe/Bucharest",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(value);
}

// Numele studentului vine din `students` la citire (nu e copiat in log): un student sters apare
// fara nume, doar cu nr. matricol din textul intrarii.
// O pagina dupa ultima (link vechi, `?pagina=99999`) → ultima pagina, fara OFFSET uriase.
export async function getAuditPage(requestedPage: number) {
  const [{ total }] = await db.select({ total: count() }).from(adminAuditLog);
  const pageCount = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const rows = await db
    .select({
      id: adminAuditLog.id,
      createdAt: adminAuditLog.createdAt,
      action: adminAuditLog.action,
      summary: adminAuditLog.summary,
      studentId: adminAuditLog.studentId,
      studentName: students.fullName,
    })
    .from(adminAuditLog)
    .leftJoin(students, eq(students.id, adminAuditLog.studentId))
    .orderBy(desc(adminAuditLog.createdAt), desc(adminAuditLog.id))
    .limit(AUDIT_PAGE_SIZE)
    .offset((page - 1) * AUDIT_PAGE_SIZE);

  return { rows, total, page, pageCount };
}
