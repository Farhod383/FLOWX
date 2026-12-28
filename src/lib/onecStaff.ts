// 1C UNF xodimini ERP xodimiga taklif qilish: imlo farqlarini (Yo'ldashev/Yuldashev, Xusniddin/Husniddin) hisobga oladi.
export interface OnecPerson { ref: string; name: string; note?: string | null }
export interface ErpPerson { id: string; name: string; code: string }

export const nameKey = (raw: string) => {
  let s = raw.toLowerCase().replace(/\(.*?\)/g, " ").replace(/[‘’ʻʼ`]/g, "'").trim().split(/\s+/).slice(0, 2).join(" ");
  for (const [a, b] of [["yo'", "yu"], ["ye", "e"], ["yo", "yu"], ["'", ""], ["x", "h"], ["q", "k"], ["o", "a"], ["dj", "j"], ["iy", "i"], ["ya", "a"], ["e", "i"]]) s = s.split(a).join(b);
  return s.replace(/(.)\1/g, "$1");
};

const distance = (a: string, b: string) => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};

export const similarity = (a: string, b: string) => {
  const x = nameKey(a), y = nameKey(b), n = Math.max(x.length, y.length);
  return n ? 1 - distance(x, y) / n : 0;
};

/** ref → taklif qilingan ERP xodimi. Eng o'xshashidan boshlab, har kim bir marta. Bir xil o'xshash ikki nomzod bo'lsa taklif yo'q. */
export function suggestLinks(onec: OnecPerson[], erp: ErpPerson[], min = 0.8): Record<string, ErpPerson> {
  const pairs = onec.flatMap((o) => erp.map((e) => ({ o, e, s: similarity(o.name, e.name) }))).filter((p) => p.s >= min).sort((a, b) => b.s - a.s);
  const out: Record<string, ErpPerson> = {};
  const used = new Set<string>();
  for (const { o, e, s } of pairs) {
    if (out[o.ref] || used.has(e.id)) continue;
    if (pairs.some((p) => p.s === s && ((p.o === o && p.e !== e && !used.has(p.e.id)) || (p.e === e && p.o !== o && !out[p.o.ref])))) continue;
    out[o.ref] = e; used.add(e.id);
  }
  return out;
}
