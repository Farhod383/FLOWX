/**
 * Kamandirovka / remont yopilishidagi hisobot (424-son Nizom 6-shakl «Xizmat safari hisoboti» asosida).
 * Yozish o'rniga — tanlash: natija, sabab, bajarilgan ishlar, ilovalar. Mantiqiy tekshiruvlar validateReport'da.
 */

export type TripType = "remont" | "boshqa";
export type RepairPlace = "safar" | "ishxona";

export const TRIP_TYPE_LABEL: Record<TripType, string> = { remont: "Remont uchun", boshqa: "Boshqa maqsadda" };
export const PLACE_LABEL: Record<RepairPlace, string> = {
  safar: "Safarda (mijoz oldiga borildi)",
  ishxona: "Ishxonada (mijoz zavodga olib keldi)",
};

/** Safar sababi (6-shakl: «Safarning sababi»). */
export const REASONS = [
  { value: "kafolat", label: "Reklamatsiya bo'yicha ta'mirlash (kafolat)" },
  { value: "montaj", label: "Montaj yoki ishga tushirish-sozlash" },
  { value: "profilaktika", label: "Profilaktik ko'rik / texnik xizmat" },
  { value: "boshqa", label: "Boshqa" },
] as const;

/** Natija (6-shakl: «Natija»). */
export const RESULTS = [
  { value: "full", label: "Nosozlik to'liq bartaraf etildi" },
  { value: "partial", label: "Qisman bartaraf etildi" },
  { value: "none", label: "Bartaraf etilmadi" },
] as const;

/** Nima uchun to'liq bajarilmadi. */
export const FAIL_REASONS = [
  { value: "parts", label: "Ehtiyot qism yo'q edi" },
  { value: "time", label: "Vaqt yetmadi" },
  { value: "to_factory", label: "Zavodga olib kelish kerak" },
  { value: "client", label: "Mijoz tomonidan (ruxsat bermadi / texnika yo'q edi)" },
  { value: "other", label: "Boshqa" },
] as const;

/** Aniqlangan sabab — haqiqatda nima chiqdi. */
export const CAUSES = [
  { value: "factory_defect", label: "Ishlab chiqarish nuqsoni (bizning xato)" },
  { value: "misuse", label: "Noto'g'ri ekspluatatsiya (mijoz)" },
  { value: "wear", label: "Tabiiy yeyilish" },
  { value: "electrics", label: "Elektrika nosozligi" },
  { value: "hydraulics", label: "Gidravlika nosozligi" },
  { value: "chassis", label: "Shassi / avtomobil qismi" },
  { value: "no_defect", label: "Nosozlik tasdiqlanmadi" },
  { value: "other", label: "Boshqa" },
] as const;

/** Bajarilgan ishlar (bir nechtasini belgilash mumkin). */
export const WORKS = [
  { value: "diagnostics", label: "Diagnostika" },
  { value: "welding", label: "Payvandlash" },
  { value: "replace", label: "Detal almashtirildi" },
  { value: "adjust", label: "Sozlash / regulirovka" },
  { value: "electrics", label: "Elektrika ta'miri" },
  { value: "hydraulics", label: "Gidravlika ta'miri" },
  { value: "paint", label: "Bo'yash" },
  { value: "montaj", label: "Montaj / ishga tushirish" },
  { value: "training", label: "Mijozga o'rgatildi" },
] as const;

/** Ilovalar (6-shakl: «Ilovalar»). */
export const ATTACHMENTS = [
  { value: "claim", label: "Reklamatsiya dalolatnomasi" },
  { value: "tickets", label: "Chiptalar" },
  { value: "receipts", label: "Cheklar" },
  { value: "timesheet", label: "Ish vaqti varaqasi (8-shakl)" },
  { value: "acceptance", label: "Mijoz imzolagan qabul hujjati" },
  { value: "photos", label: "Rasmlar" },
] as const;

/** Boshqa maqsaddagi safar natijasi. */
export const GOALS = [
  { value: "done", label: "Maqsad bajarildi" },
  { value: "partial", label: "Qisman bajarildi" },
  { value: "not", label: "Bajarilmadi" },
] as const;

export type ReportPart = { product_id: string | null; name: string; qty: number; warranty: boolean };

export interface TripReport {
  kind: TripType;
  place?: RepairPlace | null;
  returned_on: string;            // YYYY-MM-DD — haqiqiy qaytgan / ta'mir tugagan sana
  // remont
  result?: "full" | "partial" | "none";
  fail_reason?: string | null;
  cause?: string;
  warranty?: boolean;
  works?: string[];
  parts?: ReportPart[];
  client_accepted?: boolean;
  client_rep?: string | null;
  hours_total?: number;
  hours_over?: number;
  overtime_order?: boolean;
  // boshqa
  goal?: "done" | "partial" | "not";
  attachments?: string[];
  note?: string | null;
}

export const labelOf = (list: readonly { value: string; label: string }[], v?: string | null) =>
  list.find((x) => x.value === v)?.label ?? (v || "—");

/** Kunlar soni (boshlanish va tugash kuni ham kiradi). */
export function daysBetween(start: string, end: string): number {
  const a = new Date(`${start}T00:00:00`), b = new Date(`${end}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
}

/**
 * Mantiqiy tekshiruv. Xatolar ro'yxatini qaytaradi (bo'sh — hammasi to'g'ri).
 * today — YYYY-MM-DD (testlar uchun beriladi).
 */
export function validateReport(r: TripReport, startDate: string, today: string): string[] {
  const e: string[] = [];
  if (!r.returned_on) e.push("Qaytgan (tugagan) sanani kiriting");
  else {
    if (r.returned_on < startDate) e.push("Qaytgan sana boshlanish sanasidan oldin bo'lishi mumkin emas");
    if (r.returned_on > today) e.push("Qaytgan sana kelajakda bo'lishi mumkin emas");
  }
  if (r.kind === "boshqa") {
    if (!r.goal) e.push("Maqsad bajarildimi — tanlang");
    if (r.goal && r.goal !== "done" && !r.note?.trim()) e.push("Nima uchun to'liq bajarilmaganini izohda yozing");
    return e;
  }
  if (!r.result) e.push("Natijani tanlang");
  if (r.result && r.result !== "full") {
    if (!r.fail_reason) e.push("Nima uchun to'liq bartaraf etilmaganini tanlang");
    if (r.fail_reason === "other" && !r.note?.trim()) e.push("«Boshqa» sababni izohda yozing");
  }
  if (!r.cause) e.push("Aniqlangan sababni tanlang");
  if (r.cause === "other" && !r.note?.trim()) e.push("Aniqlangan «Boshqa» sababni izohda yozing");
  if (r.result && r.result !== "none" && !(r.works ?? []).length) e.push("Kamida bitta bajarilgan ishni belgilang");
  if ((r.works ?? []).includes("replace") && !(r.parts ?? []).length) e.push("«Detal almashtirildi» belgilangan — ishlatilgan ehtiyot qismni kiriting");
  for (const p of r.parts ?? []) {
    if (!p.name?.trim()) e.push("Ehtiyot qism nomi bo'sh");
    if (!(Number(p.qty) > 0)) e.push(`«${p.name || "ehtiyot qism"}» soni 0 dan katta bo'lsin`);
  }
  if (r.result === "full" && r.client_accepted === false && !r.note?.trim())
    e.push("Ish to'liq bajarilgan, lekin mijoz qabul qilmagan — sababini izohda yozing");
  const total = Number(r.hours_total || 0), over = Number(r.hours_over || 0);
  if (total < 0 || over < 0) e.push("Soatlar manfiy bo'lishi mumkin emas");
  if (over > total) e.push("Jadvaldan ortiq soat jami ish soatidan ko'p bo'lishi mumkin emas");
  if (r.returned_on && r.returned_on >= startDate) {
    const days = daysBetween(startDate, r.returned_on);
    if (total > days * 14) e.push(`Jami ish soati ${days} kunga ${days * 14} soatdan oshmasin (kuniga 14 soatgacha)`);
  }
  if (over > 0 && !r.overtime_order) e.push("Jadvaldan ortiq soat bor — direktor buyrug'i (10-shakl) borligini belgilang, aks holda 0 yozing");
  return e;
}
