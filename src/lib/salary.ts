// Xodimlarga to'lov turlari (1C:УК bilan bir xil yuritish uchun): avans, oylik, bonus...
// Bazada: cash_expenses.salary_kind + salary_period (0105). Bu fayl Deno/React'siz — testlanadi.

export const SALARY_KINDS = ["advance", "salary", "bonus", "penalty", "other"] as const;
export type SalaryKind = typeof SALARY_KINDS[number];

export const SALARY_KIND_LABELS: Record<SalaryKind, string> = {
  advance: "Avans",
  salary: "Oylik",
  bonus: "Bonus",
  penalty: "Jarima",
  other: "Boshqa",
};

/** Kassadan beriladigan turlar (jarima kassadan chiqmaydi). */
export const PAYABLE_SALARY_KINDS: SalaryKind[] = ["advance", "salary", "bonus", "other"];

export const isSalaryKind = (v: unknown): v is SalaryKind =>
  typeof v === "string" && (SALARY_KINDS as readonly string[]).includes(v);

/** Chiqim sababi ish haqiga oidmi — bazadagi public.is_salary_reason bilan bir xil. */
export function isSalaryReason(reason: string | null | undefined): boolean {
  return /(ish haqi|ish xaqi|oylik|зарплат|заработн)/.test((reason ?? "").toLowerCase());
}

/** Oy kaliti "YYYY-MM" (Toshkent vaqti bo'yicha). */
export function monthKey(v: string | Date | null | undefined): string {
  if (!v) return "";
  if (typeof v === "string" && /^\d{4}-\d{2}(-\d{2})?$/.test(v)) return v.slice(0, 7);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const t = new Date(d.getTime() + 5 * 3600_000);
  return t.toISOString().slice(0, 7);
}

/** "YYYY-MM" → bazadagi salary_period ("YYYY-MM-01"). */
export const periodDate = (month: string) => (/^\d{4}-\d{2}$/.test(month) ? `${month}-01` : null);

const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
export function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(month ?? "");
  if (!m) return "—";
  return `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export type SalaryPayment = {
  id: string;
  recipient_id: string | null;
  salary_kind: string | null;
  salary_period: string | null;
  expense_date: string;
  amount: number | string;
  total_uzs: number | string | null;
  currency?: string | null;
};

/** To'lov qaysi oy uchun: salary_period, bo'lmasa to'lov sanasining oyi. */
export const paymentMonth = (p: Pick<SalaryPayment, "salary_period" | "expense_date">) =>
  monthKey(p.salary_period) || monthKey(p.expense_date);

/** So'mdagi qiymati (valyutada berilgan bo'lsa total_uzs). */
export const paymentUzs = (p: Pick<SalaryPayment, "amount" | "total_uzs">) =>
  Number(p.total_uzs) || Number(p.amount) || 0;

export type SalaryTotals = Record<SalaryKind, number> & { paid: number; count: number };

export const emptyTotals = (): SalaryTotals => ({ advance: 0, salary: 0, bonus: 0, penalty: 0, other: 0, paid: 0, count: 0 });

/**
 * Bir oy bo'yicha xodimlar kesimida yig'indi (1C «Расчеты с персоналом» ga o'xshash):
 * avans, oylik, bonus alohida; «paid» = kassadan berilgan jami (jarima kirmaydi).
 */
export function summarizeByEmployee(payments: SalaryPayment[], month: string): Map<string, SalaryTotals> {
  const out = new Map<string, SalaryTotals>();
  for (const p of payments) {
    if (!p.recipient_id || !isSalaryKind(p.salary_kind)) continue;
    if (paymentMonth(p) !== month) continue;
    const t = out.get(p.recipient_id) ?? emptyTotals();
    const v = paymentUzs(p);
    t[p.salary_kind] += v;
    if (p.salary_kind !== "penalty") t.paid += v;
    t.count += 1;
    out.set(p.recipient_id, t);
  }
  return out;
}

/** Bitta xodimning oyma-oy tarixi (yangi oy birinchi). */
export function summarizeByMonth(payments: SalaryPayment[]): { month: string; totals: SalaryTotals }[] {
  const m = new Map<string, SalaryTotals>();
  for (const p of payments) {
    if (!isSalaryKind(p.salary_kind)) continue;
    const key = paymentMonth(p);
    const t = m.get(key) ?? emptyTotals();
    const v = paymentUzs(p);
    t[p.salary_kind] += v;
    if (p.salary_kind !== "penalty") t.paid += v;
    t.count += 1;
    m.set(key, t);
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, totals]) => ({ month, totals }));
}

/**
 * Oklad bo'yicha qolgan summa (oklad kiritilmagan bo'lsa null): oklad − jarima − avans − oylik.
 * Bonus va «boshqa» okladdan tashqari hisoblanadi.
 */
export function remainingByOklad(oklad: number | null | undefined, t: SalaryTotals): number | null {
  const o = Number(oklad) || 0;
  if (o <= 0) return null;
  return o - t.penalty - t.advance - t.salary;
}
