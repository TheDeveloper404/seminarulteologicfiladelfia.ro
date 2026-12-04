import { describe, expect, it, vi } from "vitest";
import { adminAuditLog } from "@/db/schema";
import { formatAuditDate, formatAuditMonth, recordAdminChange, type DbTransaction } from "./admin-audit";
import { auditCategoryLabel, parseAuditPage } from "./queries";

describe("recordAdminChange", () => {
  it("scrie intrarea in tranzactia primita, cu adminul din sesiune", async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn().mockReturnValue({ values });

    await recordAdminChange({ insert } as unknown as DbTransaction, { adminId: 3 }, {
      action: "grade.add", studentId: 7, summary: "Nota adaugata", details: { grade: "9" },
    });

    expect(insert).toHaveBeenCalledExactlyOnceWith(adminAuditLog);
    expect(values).toHaveBeenCalledExactlyOnceWith({
      adminId: 3, action: "grade.add", studentId: 7, summary: "Nota adaugata", details: { grade: "9" },
    });
  });

  it("fara student/detalii → null in coloanele respective", async () => {
    const values = vi.fn().mockResolvedValue(undefined);
    await recordAdminChange({ insert: () => ({ values }) } as unknown as DbTransaction, { adminId: null }, {
      action: "gallery.album_create", summary: "Album creat",
    });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ adminId: null, studentId: null, details: null }));
  });

  it("propaga eroarea, ca tranzactia modificarii sa se anuleze", async () => {
    const failure = new Error("insert failed");
    const tx = { insert: () => ({ values: () => Promise.reject(failure) }) } as unknown as DbTransaction;
    await expect(recordAdminChange(tx, { adminId: 1 }, { action: "x.y", summary: "s" })).rejects.toBe(failure);
  });
});

describe("helpers istoric", () => {
  it("formatAuditDate: data ISO → zz.ll.aaaa", () => {
    expect(formatAuditDate("2026-12-04")).toBe("04.12.2026");
    expect(formatAuditDate("2026-10-01T00:00:00.000Z")).toBe("01.10.2026");
  });

  it("formatAuditMonth: luna de taxe (AAAA-LL sau AAAA-LL-ZZ) → ll.aaaa", () => {
    expect(formatAuditMonth("2026-10")).toBe("10.2026");
    expect(formatAuditMonth("2026-01-01")).toBe("01.2026");
  });

  it.each([
    [undefined, 1], ["", 1], ["0", 1], ["-2", 1], ["abc", 1], ["1.5", 1], ["9999999", 1], ["3", 3],
  ])("parseAuditPage(%s) → %s", (value, expected) => {
    expect(parseAuditPage(value)).toBe(expected);
  });

  it("auditCategoryLabel: sectiunea din prefixul actiunii", () => {
    expect(auditCategoryLabel("grade.update")).toBe("Note");
    expect(auditCategoryLabel("tuition.payment")).toBe("Taxe");
    expect(auditCategoryLabel("necunoscut.x")).toBe("necunoscut.x");
  });
});
