import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/require-admin", () => ({ requireAdmin: vi.fn().mockResolvedValue({ adminId: 1 }) }));
vi.mock("./generate-public-id", () => ({ generateUniquePublicId: vi.fn().mockResolvedValue("AB12CD") }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("test redirect"); } }));

const { tx, valuesMock, addNewStudentToTuitionMock } = vi.hoisted(() => {
  const valuesMock = vi.fn();
  return {
    valuesMock,
    tx: { insert: () => ({ values: (row: unknown) => valuesMock(row) }) },
    addNewStudentToTuitionMock: vi.fn(),
  };
});
vi.mock("@/db", () => ({ db: { transaction: (fn: (t: unknown) => unknown) => fn(tx) } }));
vi.mock("@/lib/tuition/enroll", () => ({
  addNewStudentToTuition: (executor: unknown, studentId: number) => addNewStudentToTuitionMock(executor, studentId),
}));

const { createStudent } = await import("./actions");

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

// "o data adaugat un student, egal in ce luna, el trebuie sa apara" la taxe (Liviu, 2026-11-21) —
// si pentru adaugarea manuala din /admin/studenti, nu doar pentru importul din registru.
describe("createStudent — adaugarea la taxe", () => {
  beforeEach(() => {
    valuesMock.mockReset().mockReturnValue({ returning: async () => [{ id: 42 }] });
    addNewStudentToTuitionMock.mockReset().mockResolvedValue(undefined);
  });

  it("adauga studentul creat la taxe, cu id-ul lui, in aceeasi tranzactie", async () => {
    await expect(createStudent(null, form({ fullName: "Popescu Ion", enrollmentYear: "2026" }))).rejects.toThrow("test redirect");

    expect(valuesMock).toHaveBeenCalledWith(expect.objectContaining({ fullName: "Popescu Ion", enrollmentYear: 2026 }));
    expect(addNewStudentToTuitionMock).toHaveBeenCalledExactlyOnceWith(tx, 42);
  });

  it("daca adaugarea la taxe esueaza, eroarea urca si nu se ajunge la redirect (tranzactia nu e confirmata)", async () => {
    addNewStudentToTuitionMock.mockRejectedValue(new Error("tuition failure"));

    await expect(createStudent(null, form({ fullName: "Popescu Ion", enrollmentYear: "2026" }))).rejects.toThrow("tuition failure");
  });

  it("date invalide: nu creeaza studentul si nu atinge taxele", async () => {
    expect(await createStudent(null, form({ fullName: "", enrollmentYear: "2026" }))).toEqual({ error: "Numele complet este obligatoriu." });
    expect(valuesMock).not.toHaveBeenCalled();
    expect(addNewStudentToTuitionMock).not.toHaveBeenCalled();
  });
});
