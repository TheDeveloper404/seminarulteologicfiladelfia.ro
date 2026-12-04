import { describe, expect, it, vi, beforeEach } from "vitest";

const requireAdminMock = vi.fn();
vi.mock("@/lib/auth/require-admin", () => ({
  requireAdmin: () => requireAdminMock(),
}));

const generatePublicIdMock = vi.fn();
vi.mock("./generate-public-id", () => ({
  generateUniquePublicId: () => generatePublicIdMock(),
}));

const parseRegistryFileMock = vi.fn();
vi.mock("./import", () => ({
  parseRegistryFile: (buffer: Buffer, name: string) => parseRegistryFileMock(buffer, name),
}));

const executeMock = vi.fn();
vi.mock("@/db", () => ({
  db: {
    transaction: (fn: (tx: unknown) => unknown) => fn({ execute: (query: unknown) => executeMock(query) }),
  },
}));

const addNewStudentToTuitionMock = vi.fn();
vi.mock("@/lib/tuition/enroll", () => ({
  addNewStudentToTuition: (_tx: unknown, studentId: number) => addNewStudentToTuitionMock(studentId),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const auditMock = vi.fn();
vi.mock("@/lib/audit/admin-audit", () => ({
  recordAdminChange: (_tx: unknown, session: unknown, entry: unknown) => auditMock(session, entry),
}));

const { importStudentsFromRegistry } = await import("./import-actions");

function formDataWith(fileName: string, enrollmentYear = "2026") {
  const formData = new FormData();
  const file = new File(["dummy"], fileName, { type: "application/octet-stream" });
  formData.set("file", file);
  formData.set("enrollmentYear", enrollmentYear);
  return formData;
}

function row(rowNumber: number, fullName: string) {
  return {
    rowNumber,
    fullName,
    birthDate: null,
    birthLocality: null,
    birthCounty: null,
    address: null,
    homeChurch: null,
    phone: null,
  };
}

describe("importStudentsFromRegistry — row-level resilience (code review 2026-08-20)", () => {
  beforeEach(() => {
    requireAdminMock.mockReset().mockResolvedValue({ adminId: 1 });
    auditMock.mockReset().mockResolvedValue(undefined);
    generatePublicIdMock.mockReset();
    parseRegistryFileMock.mockReset();
    executeMock.mockReset();
    addNewStudentToTuitionMock.mockReset();
  });

  it("reports a row as a duplicate (not created) when the atomic INSERT...WHERE NOT EXISTS affects 0 rows", async () => {
    parseRegistryFileMock.mockResolvedValue({ rows: [row(2, "Popescu Ion")], issues: [] });
    generatePublicIdMock.mockResolvedValue("AB12CD");
    executeMock.mockResolvedValue({ rowCount: 0, rows: [] });

    const result = await importStudentsFromRegistry(null, formDataWith("registru.xlsx"));

    expect(result).toEqual({
      created: 0,
      skipped: [
        {
          rowNumber: 2,
          reason: "Popescu Ion: există deja un student cu acest nume — nu a fost importat, verifică manual.",
        },
      ],
    });
    expect(addNewStudentToTuitionMock).not.toHaveBeenCalled();
  });

  it("counts a row as created when the insert affects 1 row", async () => {
    parseRegistryFileMock.mockResolvedValue({ rows: [row(2, "Popescu Ion")], issues: [] });
    generatePublicIdMock.mockResolvedValue("AB12CD");
    executeMock.mockResolvedValue({ rowCount: 1, rows: [{ id: 7, matricol_number: 720 }] });

    const result = await importStudentsFromRegistry(null, formDataWith("registru.xlsx"));

    expect(result).toEqual({ created: 1, skipped: [] });
  });

  // Istoric: fiecare student importat apare cu nr. matricol, fara nume/date personale in log.
  it("records each imported student in the history, without personal data", async () => {
    parseRegistryFileMock.mockResolvedValue({ rows: [row(2, "Popescu Ion")], issues: [] });
    generatePublicIdMock.mockResolvedValue("AB12CD");
    executeMock.mockResolvedValue({ rowCount: 1, rows: [{ id: 7, matricol_number: 720 }] });

    await importStudentsFromRegistry(null, formDataWith("registru.xlsx"));

    expect(auditMock).toHaveBeenCalledExactlyOnceWith({ adminId: 1 }, {
      action: "student.import",
      studentId: 7,
      summary: "Student adaugat prin import (nr. matricol 720, inscris 2026)",
      details: { matricolNumber: 720, enrollmentYear: 2026 },
    });
    expect(JSON.stringify(auditMock.mock.calls)).not.toContain("Popescu");
  });

  it("does not record a duplicate row that was not inserted", async () => {
    parseRegistryFileMock.mockResolvedValue({ rows: [row(2, "Popescu Ion")], issues: [] });
    generatePublicIdMock.mockResolvedValue("AB12CD");
    executeMock.mockResolvedValue({ rowCount: 0, rows: [] });

    await importStudentsFromRegistry(null, formDataWith("registru.xlsx"));

    expect(auditMock).not.toHaveBeenCalled();
  });

  it("reports the row as not imported when its history entry cannot be written", async () => {
    parseRegistryFileMock.mockResolvedValue({ rows: [row(2, "Popescu Ion")], issues: [] });
    generatePublicIdMock.mockResolvedValue("AB12CD");
    executeMock.mockResolvedValue({ rowCount: 1, rows: [{ id: 7, matricol_number: 720 }] });
    auditMock.mockRejectedValue(new Error("audit insert failed"));

    const result = await importStudentsFromRegistry(null, formDataWith("registru.xlsx"));

    expect(result).toMatchObject({ created: 0, skipped: [{ rowNumber: 2 }] });
  });

  // "o data adaugat un student, egal in ce luna, el trebuie sa apara" la taxe (Liviu, 2026-11-21)
  it("adds the newly created student to tuition, inside the same transaction as the insert", async () => {
    parseRegistryFileMock.mockResolvedValue({ rows: [row(2, "Popescu Ion")], issues: [] });
    generatePublicIdMock.mockResolvedValue("AB12CD");
    executeMock.mockResolvedValue({ rowCount: 1, rows: [{ id: 7, matricol_number: 720 }] });

    await importStudentsFromRegistry(null, formDataWith("registru.xlsx"));

    expect(addNewStudentToTuitionMock).toHaveBeenCalledExactlyOnceWith(7);
  });

  it("does not stop the batch when one row's insert throws — the rest of the file still gets processed", async () => {
    parseRegistryFileMock.mockResolvedValue({
      rows: [row(2, "Rândul care pică"), row(3, "Rândul următor")],
      issues: [],
    });
    generatePublicIdMock.mockResolvedValue("AB12CD");
    executeMock
      .mockRejectedValueOnce(new Error("connection reset"))
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 8, matricol_number: 721 }] });

    const result = await importStudentsFromRegistry(null, formDataWith("registru.xlsx"));

    expect(result).toMatchObject({ created: 1 });
    expect((result as { skipped: { rowNumber: number; reason: string }[] }).skipped).toEqual([
      {
        rowNumber: 2,
        reason: "Rândul care pică: eroare neașteptată la salvare — rândul nu a fost importat, poți încerca din nou separat.",
      },
    ]);
    expect(executeMock).toHaveBeenCalledTimes(2);
  });
});
