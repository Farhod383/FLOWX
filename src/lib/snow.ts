/** Qor effekti: sof hisob-kitoblar (DOM'siz), chizish — components/SnowEffect.tsx. */

export const SNOW_KEY = "erp_snow";
/** Qor uyumi ustunchasining eni (px). */
export const PILE_STEP = 6;
/** Uyumning eng katta balandligi: kartalar orasidagi 12px bo'shliqdan oshmasin. */
export const PILE_MAX = 11;

/** Faqat qishda: dekabr, yanvar, fevral. */
export const isSnowSeason = (d = new Date()) => [11, 0, 1].includes(d.getMonth());

export function snowEnabled(): boolean {
  try { return localStorage.getItem(SNOW_KEY) !== "off"; } catch { return true; }
}
export function saveSnow(on: boolean) {
  try { localStorage.setItem(SNOW_KEY, on ? "on" : "off"); } catch { /* xotira yopiq bo'lsa — faqat shu oynada */ }
}

export interface Box { left: number; top: number; width: number; height: number }

/**
 * Bitta ota ichidagi kartalar: ustma-ust turgan ro'yxat bo'lsa faqat birinchisi qoladi.
 * Yonma-yon kartalar (grid) va orasi ochiq alohida bo'limlar o'zgarmaydi.
 */
export function pickSnowBoxes<T extends { box: Box }>(siblings: T[]): T[] {
  const [first] = siblings;
  if (!first) return [];
  const oneColumn = siblings.every((s) => Math.abs(s.box.left - first.box.left) < 4);
  if (!oneColumn) return siblings;
  return siblings.filter((s, i) => {
    if (i === 0) return true;
    const prev = siblings[i - 1].box;
    return s.box.top - (prev.top + prev.height) >= 16;
  });
}

/** Har bir ustunchaning to'la balandligi: chetlari yumaloq, usti sal notekis. */
export function pileCaps(width: number, seed: number): number[] {
  const n = Math.max(2, Math.ceil(width / PILE_STEP) + 1);
  return Array.from({ length: n }, (_, i) => {
    const x = Math.min(i * PILE_STEP, width);
    const edge = Math.min(1, Math.min(x, width - x) / 18);
    const wave = 0.7 + 0.18 * Math.sin(x / 31 + seed) + 0.12 * Math.sin(x / 13 + seed * 2.3);
    return PILE_MAX * wave * Math.sqrt(edge);
  });
}

/** Uyum sekin to'ladi; true — ko'rinadigan o'zgarish bo'ldi. */
export function growPile(heights: number[], caps: number[], k: number): boolean {
  let moved = false;
  for (let i = 0; i < heights.length; i++) {
    const d = (caps[i] - heights[i]) * k;
    heights[i] += d;
    if (Math.abs(d) > 0.01) moved = true;
  }
  return moved;
}

/** Qor parchasi x nuqtaga tushdi: shu joy va yonlari ozgina ko'tariladi. */
export function landFlake(heights: number[], caps: number[], x: number, size: number) {
  const c = Math.round(x / PILE_STEP);
  for (let i = Math.max(0, c - 3); i <= Math.min(heights.length - 1, c + 3); i++) {
    heights[i] = Math.min(caps[i], heights[i] + size * 0.45 * Math.exp(-((i - c) ** 2) / 3));
  }
}
