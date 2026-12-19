/**
 * Kassa chiqimi qaysi kassaga kirim bo'lib o'tadi (cash_expenses.purpose).
 * Bazadagi set_cash_expense_supply_purpose (0103) bilan bir xil:
 * sabab «Ta'minot 2…» → supply2, «Ta'minot…» → supply, aks holda foydalanuvchi tanlagani (odatda yo'q).
 */
export type ExpenseKassa = "" | "supply" | "supply2";

const norm = (s: string) => s.trim().toLowerCase().replace(/[’`ʼ‘]/g, "'").replace(/\s+/g, " ");

export function kassaFromReason(reason: string): ExpenseKassa {
  const r = norm(reason);
  if (/^(ta'?minot|ta minot|таъминот|таминот) ?2/.test(r)) return "supply2";
  if (/^(ta'?minot|ta minot|таъминот|таминот)( |$)/.test(r)) return "supply";
  return "";
}

export function expensePurpose(reason: string, kassa: ExpenseKassa): "supply" | "supply2" | null {
  return kassaFromReason(reason) || kassa || null;
}
