import { describe, expect, it } from "vitest";
import { describeStudentChanges, type StudentEditValues } from "./audit-diff";

const base: StudentEditValues = {
  matricolNumber: 712,
  fullName: "Popescu Ion",
  phone: "0722000000",
  email: null,
  enrollmentYear: 2025,
  studyYear: 1,
  graduated: false,
  graduatedAt: null,
  birthDate: "2000-01-02",
  birthLocality: "Petrosani",
  birthCounty: "Hunedoara",
  address: "Str. Exemplu 1",
  baptismDate: null,
  homeChurch: "Filadelfia",
  notes: null,
};

describe("describeStudentChanges", () => {
  it("returneaza null cand nu s-a schimbat nimic (inclusiv gol vs null)", () => {
    expect(describeStudentChanges(base, { ...base, email: null, notes: null })).toBeNull();
  });

  it("arata valorile vechi → noi la datele academice", () => {
    const change = describeStudentChanges(base, { ...base, studyYear: 2, matricolNumber: 713 });
    expect(change?.summary).toBe("Fisa studentului: Nr. matricol: 712 → 713; An de studiu: 1 → 2");
    expect(change?.details).toEqual({
      academic: { matricolNumber: { from: "712", to: "713" }, studyYear: { from: "1", to: "2" } },
      personalFields: [],
    });
  });

  it("la absolvire arata da/nu si data, comparata pe zi", () => {
    const change = describeStudentChanges(base, {
      ...base, graduated: true, graduatedAt: new Date("2026-06-30T10:00:00Z"),
    });
    expect(change?.summary).toBe("Fisa studentului: Absolvent: nu → da; Data absolvirii: — → 30.06.2026");

    const graduated = { ...base, graduated: true, graduatedAt: new Date("2026-06-30T08:00:00Z") };
    expect(describeStudentChanges(graduated, { ...graduated, graduatedAt: new Date("2026-06-30T20:00:00Z") })).toBeNull();
  });

  // Datele personale nu se copiaza in istoric: doar numele campului.
  it("la datele personale pastreaza doar numele campurilor, fara valori", () => {
    const change = describeStudentChanges(base, {
      ...base, fullName: "Popescu Ioan", phone: "0733111111", address: "Str. Noua 2",
    });
    expect(change?.summary).toBe("Fisa studentului: Modificat: Nume, Telefon, Adresa");
    const serialized = JSON.stringify(change);
    for (const value of ["Popescu", "0722", "0733", "Exemplu", "Noua"]) {
      expect(serialized).not.toContain(value);
    }
  });
});
