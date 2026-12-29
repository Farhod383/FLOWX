/** Kassa → Avans (0104): hali kelmagan tovar uchun oldindan to'lov. Yechish mantiqi bazada (trg_stock_movement_apply_advance). */
export type AdvanceStatus = "open" | "closed" | "cancelled";

export interface SupplierAdvance {
  id: string;
  product_id: string;
  product_name: string;
  source: string;
  order_id: string | null;
  order?: { order_number: string } | null;
  quantity: number | null;
  amount: number;
  currency: string;
  payment_type: string;
  applied_amount: number;
  status: AdvanceStatus;
  comment: string | null;
  paid_at: string;
  closed_at: string | null;
  created_by_name: string | null;
}

export const ADVANCE_STATUS_META: Record<AdvanceStatus, { label: string; cls: string }> = {
  open: { label: "Tovar kutilmoqda", cls: "bg-status-yellow/15 text-status-yellow border-status-yellow/30" },
  closed: { label: "Yopildi", cls: "bg-status-green/15 text-status-green border-status-green/30" },
  cancelled: { label: "Bekor qilindi", cls: "text-muted-foreground" },
};

/** Avansning hali ishlatilmagan qismi (bekor qilingan avansda 0). */
export function advanceRemaining(a: Pick<SupplierAdvance, "amount" | "applied_amount" | "status">): number {
  if (a.status === "cancelled") return 0;
  return Math.max(0, (Number(a.amount) || 0) - (Number(a.applied_amount) || 0));
}
