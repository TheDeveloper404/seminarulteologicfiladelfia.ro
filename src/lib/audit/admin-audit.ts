import { db } from "@/db";
import { adminAuditLog } from "@/db/schema";

// Tranzactia primita de callback-ul `db.transaction(async (tx) => ...)`.
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AdminAuditEntry = {
  action: string;
  summary: string;
  studentId?: number | null;
  details?: Record<string, unknown>;
};

// Scrie o intrare in istoricul modificarilor, in tranzactia modificarii: daca intrarea nu se poate
// scrie, modificarea se anuleaza si ea (ori ambele, ori niciuna). Nu pune aici nume, telefon,
// adresa sau alte date personale ale studentului — doar id-ul lui si valorile academice/financiare.
export async function recordAdminChange(
  tx: DbTransaction,
  session: { adminId: number | null },
  entry: AdminAuditEntry
): Promise<void> {
  await tx.insert(adminAuditLog).values({
    adminId: session.adminId,
    action: entry.action,
    studentId: entry.studentId ?? null,
    summary: entry.summary,
    details: entry.details ?? null,
  });
}

// „2026-10-01" → „10.2026" (luna de taxe), pentru textele din istoric.
export function formatAuditMonth(isoDate: string): string {
  const [year, month] = isoDate.slice(0, 7).split("-");
  return `${month}.${year}`;
}

// „2026-12-04" → „04.12.2026", pentru textele din istoric.
export function formatAuditDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-");
  return `${day}.${month}.${year}`;
}
