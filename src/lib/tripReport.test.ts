import { describe, expect, it } from "vitest";
import { daysBetween, validateReport, type TripReport } from "./tripReport";

const base: TripReport = {
  kind: "remont", place: "safar", returned_on: "2026-12-10", result: "full", cause: "wear",
  works: ["diagnostics"], parts: [], client_accepted: true, hours_total: 16, hours_over: 0,
};

describe("tripReport", () => {
  it("to'g'ri hisobot o'tadi", () => {
    expect(validateReport(base, "2026-12-08", "2026-12-11")).toEqual([]);
  });
  it("sana mantiqi", () => {
    expect(validateReport({ ...base, returned_on: "2026-12-07" }, "2026-12-08", "2026-12-11").join()).toMatch(/oldin/);
    expect(validateReport({ ...base, returned_on: "2026-12-12" }, "2026-12-08", "2026-12-11").join()).toMatch(/kelajakda/);
  });
  it("to'liq bo'lmasa sabab shart", () => {
    expect(validateReport({ ...base, result: "partial" }, "2026-12-08", "2026-12-11").join()).toMatch(/bartaraf etilmaganini/);
    expect(validateReport({ ...base, result: "partial", fail_reason: "parts" }, "2026-12-08", "2026-12-11")).toEqual([]);
  });
  it("detal almashtirilsa qism shart", () => {
    expect(validateReport({ ...base, works: ["replace"] }, "2026-12-08", "2026-12-11").join()).toMatch(/ehtiyot qism/);
  });
  it("soatlar mantiqi", () => {
    expect(validateReport({ ...base, hours_over: 20 }, "2026-12-08", "2026-12-11").join()).toMatch(/ko'p bo'lishi mumkin emas/);
    expect(validateReport({ ...base, hours_total: 60 }, "2026-12-08", "2026-12-11").join()).toMatch(/oshmasin/);
    expect(validateReport({ ...base, hours_over: 2 }, "2026-12-08", "2026-12-11").join()).toMatch(/10-shakl/);
    expect(validateReport({ ...base, hours_over: 2, overtime_order: true }, "2026-12-08", "2026-12-11")).toEqual([]);
  });
  it("boshqa maqsad", () => {
    const b: TripReport = { kind: "boshqa", returned_on: "2026-12-10", goal: "partial" };
    expect(validateReport(b, "2026-12-08", "2026-12-11").join()).toMatch(/izohda/);
    expect(validateReport({ ...b, note: "uchrashuv qoldirildi" }, "2026-12-08", "2026-12-11")).toEqual([]);
  });
  it("kunlar", () => { expect(daysBetween("2026-12-08", "2026-12-10")).toBe(3); });
});
