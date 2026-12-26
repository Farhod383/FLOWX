// 0105: avans / oylik turlari va «qaysi oy uchun» — PGlite'da.
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

let db: PGlite;
const EMP = "00000000-0000-0000-0000-0000000000e1";
const ins = (cols: string, vals: string) => db.query<{ id: string; salary_kind: string | null; salary_period: string | null }>(
  `insert into cash_expenses(${cols}) values (${vals}) returning id, salary_kind, salary_period::text`);

describe("avans / oylik (0105)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE TABLE cash_expenses(id uuid primary key default gen_random_uuid(), amount numeric not null default 0,
        reason text not null default '', recipient_id uuid, salary_kind text, expense_date timestamptz not null default now());
      INSERT INTO cash_expenses(amount, reason, salary_kind, expense_date) VALUES (5, 'Ish haqi (avans)', NULL, '2026-10-15'),
        (6, 'Prochi', '', '2026-10-15');
      INSERT INTO cash_expenses(amount, reason, recipient_id, salary_kind, expense_date) VALUES (7, 'Ish haqi (avans)', '${EMP}', 'avans', '2026-10-15');`);
    await db.exec(readFileSync(resolve(__dirname, "../../drizzle/migrations/0105_salary_avans_oylik.sql"), "utf8"));
  });

  it("eski qiymatlar tozalanadi, davr to'ldiriladi", async () => {
    const r = await db.query<{ amount: string; salary_kind: string | null; salary_period: string | null }>(
      `select amount::text, salary_kind, salary_period::text from cash_expenses order by amount`);
    expect(r.rows).toEqual([
      { amount: "5", salary_kind: null, salary_period: null },
      { amount: "6", salary_kind: null, salary_period: null },
      { amount: "7", salary_kind: "other", salary_period: "2026-10-01" },
    ]);
  });

  it("yangi ish haqi chiqimi turisiz yoki xodimsiz saqlanmaydi", async () => {
    await expect(ins("amount, reason", "1, 'Ish haqi (avans)'")).rejects.toThrow(/majburiy/);
    await expect(ins("amount, reason, salary_kind", "1, 'Ish haqi (avans)', 'advance'")).rejects.toThrow(/xodimga/);
    await expect(ins("amount, reason, recipient_id, salary_kind", `1, 'Oylik', '${EMP}', 'avans'`)).rejects.toThrow(/salary_kind_chk/);
    const ok = await ins("amount, reason", "1, 'Avans (tovar uchun)'");
    expect(ok.rows[0].salary_kind).toBeNull();
  });

  it("davr oyning 1-kuniga keltiriladi; berilmasa to'lov oyi", async () => {
    const a = await ins("amount, reason, recipient_id, salary_kind, salary_period, expense_date",
      `1, 'Ish haqi', '${EMP}', 'salary', '2026-12-17', '2027-01-04'`);
    expect(a.rows[0].salary_period).toBe("2026-12-01");
    const b = await ins("amount, reason, recipient_id, salary_kind, expense_date", `1, 'Ish haqi', '${EMP}', 'advance', '2026-12-10 10:00'`);
    expect(b.rows[0].salary_period).toBe("2026-12-01");
  });

  it("eski ish haqi yozuvini tur bermasdan tahrirlash mumkin; tur olib tashlansa davr ham", async () => {
    await db.exec(`update cash_expenses set amount = 55 where amount = 5`);
    await expect(db.exec(`update cash_expenses set reason = 'Oylik' where amount = 6`)).rejects.toThrow(/majburiy/);
    await db.exec(`update cash_expenses set recipient_id = '${EMP}', salary_kind = 'advance' where amount = 55`);
    const r = await db.query<{ p: string }>(`select salary_period::text p from cash_expenses where amount = 55`);
    expect(r.rows[0].p).toBe("2026-10-01");
  });
});
