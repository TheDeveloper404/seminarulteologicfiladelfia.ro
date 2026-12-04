import type { students } from "@/db/schema";
import { formatAuditDate } from "@/lib/audit/admin-audit";

type StudentRow = typeof students.$inferSelect;

export type StudentEditValues = Pick<
  StudentRow,
  | "matricolNumber" | "fullName" | "phone" | "email" | "enrollmentYear" | "studyYear"
  | "graduated" | "graduatedAt" | "birthDate" | "birthLocality" | "birthCounty"
  | "address" | "baptismDate" | "homeChurch" | "notes"
>;

// Date academice: in istoric apar cu valoarea veche → noua.
const ACADEMIC_FIELDS = {
  matricolNumber: "Nr. matricol",
  enrollmentYear: "An inscriere",
  studyYear: "An de studiu",
  graduated: "Absolvent",
  graduatedAt: "Data absolvirii",
} as const;

// Date personale: in istoric apare doar CA s-au schimbat, nu valorile (nu copiem date personale
// in log; valoarea curenta ramane doar in fisa studentului).
const PERSONAL_FIELDS = {
  fullName: "Nume",
  phone: "Telefon",
  email: "Email",
  birthDate: "Data nasterii",
  birthLocality: "Localitatea nasterii",
  birthCounty: "Judetul nasterii",
  address: "Adresa",
  baptismDate: "Data botezului",
  homeChurch: "Biserica",
  notes: "Observatii",
} as const;

function normalize(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return formatAuditDate(value.toISOString());
  if (typeof value === "boolean") return value ? "da" : "nu";
  return String(value);
}

export function describeStudentChanges(
  previous: StudentEditValues,
  next: StudentEditValues
): { summary: string; details: Record<string, unknown> } | null {
  const academic: Record<string, { from: string | null; to: string | null }> = {};
  const parts: string[] = [];

  for (const [key, label] of Object.entries(ACADEMIC_FIELDS) as [keyof typeof ACADEMIC_FIELDS, string][]) {
    const from = normalize(previous[key]);
    const to = normalize(next[key]);
    if (from === to) continue;
    academic[key] = { from, to };
    parts.push(`${label}: ${from ?? "—"} → ${to ?? "—"}`);
  }

  const personal: string[] = [];
  for (const [key, label] of Object.entries(PERSONAL_FIELDS) as [keyof typeof PERSONAL_FIELDS, string][]) {
    if (normalize(previous[key]) !== normalize(next[key])) personal.push(label);
  }
  if (personal.length > 0) parts.push(`Modificat: ${personal.join(", ")}`);

  if (parts.length === 0) return null;
  return {
    summary: `Fisa studentului: ${parts.join("; ")}`,
    details: { academic, personalFields: personal },
  };
}
