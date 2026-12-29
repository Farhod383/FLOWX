import { describe, expect, it } from "vitest";
import { isSalaryReason, monthKey, paymentMonth, remainingByOklad, shiftMonth, summarizeByEmployee, summarizeByMonth, type SalaryPayment } from "./salary";

const p = (o: Partial<SalaryPayment>): SalaryPayment => ({
  id: Math.random().toString(), recipient_id: "A", salary_kind: "advance", salary_period: null,
  expense_date: "2026-12-10T10:00:00Z", amount: 0, total_uzs: null, ...o,
});

describe("salary", () => {
  it("ish haqi sababini taniydi, tovar avansini emas", () => {
    expect(isSalaryReason("Ish haqi (avans)")).toBe(true);
    expect(isSalaryReason("Oylik")).toBe(true);
    expect(isSalaryReason("Avans (tovar uchun)")).toBe(false);
    expect(isSalaryReason("Usta haqi")).toBe(false);
  });

  it("oy kaliti Toshkent vaqtida", () => {
    expect(monthKey("2026-11-30T20:00:00Z")).toBe("2026-12");
    expect(monthKey("2026-11-01")).toBe("2026-11");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("davr berilsa — to'lov sanasidan ustun (dekabr oyligi yanvarda)", () => {
    expect(paymentMonth(p({ salary_period: "2026-12-01", expense_date: "2027-01-05T05:00:00Z" }))).toBe("2026-12");
  });

  it("xodim va oy kesimida avans/oylik alohida", () => {
    const rows = [
      p({ amount: 1_000_000 }),
      p({ salary_kind: "salary", amount: 2_000_000, salary_period: "2026-12-01", expense_date: "2027-01-03T05:00:00Z" }),
      p({ salary_kind: "penalty", amount: 100_000 }),
      p({ recipient_id: "B", salary_kind: "salary", amount: 50, currency: "USD", total_uzs: 600_000 }),
      p({ salary_kind: null, amount: 999 }),
      p({ amount: 7, salary_period: "2026-11-01" }),
    ];
    const m = summarizeByEmployee(rows, "2026-12");
    expect(m.get("A")).toMatchObject({ advance: 1_000_000, salary: 2_000_000, penalty: 100_000, paid: 3_000_000, count: 3 });
    expect(m.get("B")?.salary).toBe(600_000);
    expect(remainingByOklad(3_500_000, m.get("A")!)).toBe(400_000);
    expect(remainingByOklad(0, m.get("A")!)).toBeNull();
    const hist = summarizeByMonth(rows.filter((r) => r.recipient_id === "A"));
    expect(hist.map((h) => h.month)).toEqual(["2026-12", "2026-11"]);
  });
});
