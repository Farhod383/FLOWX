// Kunlik topshiriq matni → zakaz bosqichi taklifi. Nachalnik qisqa yozadi («Cizmasi», «Butka sepiw», «Obwivkalari»), bosqich nomi esa
// boshqacha («Chizma chizish», «kraska», «Furgon ichini obshifka qilish»), shuning uchun ish turi bo'yicha solishtiriladi.
// KINDS bazadagi work_kind (0107) bilan bir xil bo'lsin: taklif topilmasa bosqichni baza aniqlaydi.
// Bu faqat taklif: foydalanuvchi formada ko'radi va o'zgartira oladi. Bosqichni boshlash/tugatish bazada (0106).
export interface StageOption { id: string; name: string; stage_order: number; status: string }

const norm = (s: string) => s.toLowerCase().replace(/[’‘ʻʼ`´]/g, "'").replace(/w/g, "sh").replace(/c(?!h)/g, "ch").replace(/\s+/g, " ").trim();

// Tartib muhim: aniqroq ish turi oldinda («Truba sistema obvarka sborka» → svarka)
const KINDS: [string, RegExp][] = [
  ["chizma", /chizma|чертеж/],
  ["obshivka", /obshi/],
  ["bo'yoq", /krask|sepi|gruntov|bo'yo|trafaret|malyar/],
  ["elektrika", /elektr|osves|osvish|chiroq|gabarit|migalka/],
  ["ispitaniya", /isp[ie]t/],
  ["svarka", /svark|obvar|payvand/],
  ["zagatovka", /zag[ao]tov|detal/],
  ["chistka", /chistka/],
  ["zborka", /[sz]bork|yig'|ustanov|rezink|zamok/],
];
export const workKind = (s: string) => { const n = norm(s); return KINDS.find(([, re]) => re.test(n))?.[0] ?? null; };

const words = (s: string) => norm(s).split(/[^a-zа-яё']+/).filter((w) => w.length >= 4);

/** Tugamagan bosqichlardan eng mosini qaytaradi; ishonchli moslik bo'lmasa null. */
export function suggestStage(title: string, stages: StageOption[]): StageOption | null {
  const t = norm(title);
  if (!t) return null;
  const open = stages.filter((s) => s.status !== "completed").sort((a, b) => a.stage_order - b.stage_order);
  const exact = open.find((s) => norm(s.name) === t);
  if (exact) return exact;
  const kind = workKind(title);
  if (!kind) return null;
  const tw = words(title);
  let best: StageOption | null = null, top = -1;
  for (const s of open) {
    if (workKind(s.name) !== kind) continue;
    const shared = words(s.name).filter((w) => tw.some((x) => x.startsWith(w) || w.startsWith(x))).length;
    const extra = words(s.name).length - shared;
    const score = shared * 10 - extra + (s.status === "in_progress" ? 0.5 : 0);
    if (best === null || score > top) { best = s; top = score; }
  }
  return best;
}
