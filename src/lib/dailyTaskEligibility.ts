// Daily tasks module only: which HR employees may appear (active production staff).
const norm = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/[’‘ʻʼ`´]/g, "'").replace(/\s+/g, " ").trim();

const EXCLUDED = [
  "hr", "kadr", "xodimlar bo'limi", "отдел кадр", "buxgalter", "бухгалтер", "hisobchi",
  "marketing", "маркетинг", "sotuv", "менеджер по продаж", "inspektor", "инспектор",
  "ta'minot", "taminot", "snab", "снаб", "qorovul", "охран", "сторож",
  "otk", "отк", "sifat nazorat", "контроль качества", "технический контрол",
  // Ofis xodimlari (rahbariyat, moliya, savdo) — kunlik topshiriq ishlab chiqarish uchun
  "ofis", "офис", "office", "direktor", "директор", "moliya", "финанс", "oxrana", "kassir", "кассир", "yurist", "юрист",
];
const WORD_KEYS = new Set(["hr", "otk", "отк"]);

export function isDailyTaskEligible(e: { status?: string | null; department?: string | null; position?: string | null } | null | undefined): boolean {
  if (!e || (e.status ?? "active") !== "active") return false;
  const text = ` ${norm(e.department)} | ${norm(e.position)} `;
  return !EXCLUDED.some((k) => (WORD_KEYS.has(k)
    ? new RegExp(`(^|[^a-zа-я])${k}([^a-zа-я]|$)`).test(text)
    : text.includes(k)));
}

/** Daily tasks only: an order is shown while it is active (pending / in_progress / delayed); completed and cancelled orders are hidden. */
export function isDailyTaskOrderVisible(o: { status?: string | null } | null | undefined): boolean {
  return !!o && o.status !== "completed" && o.status !== "cancelled";
}

/**
 * Davomat botida o'sha kuni bejigi skanerlanganlar (0101 daily_task_scanned_employees).
 * scanned === null — ro'yxat hali kelmagan yoki bot ulanmagan: hech kim yashirilmaydi.
 */
export function filterByBotScan<T extends { id: string }>(list: T[], scanned: Set<string> | null, onlyScanned: boolean): T[] {
  if (!onlyScanned || !scanned) return list;
  return list.filter((e) => scanned.has(e.id));
}
