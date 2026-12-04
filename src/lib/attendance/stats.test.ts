import { describe, expect, it } from "vitest";
import { attendanceRate, attendanceRateFromCounts, formatAttendanceRate } from "./stats";

describe("attendanceRate", () => {
  it("fara sesiuni marcate → procent null, afisat ca —", () => {
    const rate = attendanceRate([]);
    expect(rate).toEqual({ present: 0, total: 0, percent: null });
    expect(formatAttendanceRate(rate)).toBe("—");
  });

  it("toate prezente → 100%", () => {
    expect(formatAttendanceRate(attendanceRate([{ present: true }, { present: true }]))).toBe("100% · 2 din 2");
  });

  it("rotunjeste la cel mai apropiat procent", () => {
    // 2 din 3 = 66,67% → 67%; 1 din 3 = 33,33% → 33%
    expect(attendanceRate([{ present: true }, { present: true }, { present: false }]).percent).toBe(67);
    expect(attendanceRate([{ present: true }, { present: false }, { present: false }]).percent).toBe(33);
  });
});

describe("attendanceRateFromCounts (numere agregate in SQL)", () => {
  it("da acelasi rezultat ca la calculul pe randuri", () => {
    expect(attendanceRateFromCounts(2, 3)).toEqual(attendanceRate([{ present: true }, { present: true }, { present: false }]));
    expect(attendanceRateFromCounts(0, 0)).toEqual({ present: 0, total: 0, percent: null });
  });
});
