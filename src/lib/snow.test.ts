import { describe, expect, it } from "vitest";
import { PILE_MAX, growPile, isSnowSeason, landFlake, pickSnowBoxes, pileCaps } from "./snow";

const at = (left: number, top: number, width = 300, height = 60) => ({ box: { left, top, width, height } });

describe("qor effekti", () => {
  it("faqat qish oylarida", () => {
    expect([0, 1, 2, 6, 10, 11].map((m) => isSnowSeason(new Date(2026, m, 15)))).toEqual([true, true, false, false, false, true]);
  });

  it("ro'yxatda faqat birinchi karta, gridda hammasi", () => {
    const list = [at(0, 0), at(0, 68), at(0, 136)];
    expect(pickSnowBoxes(list)).toEqual([list[0]]);
    const grid = [at(0, 0), at(312, 0), at(0, 72), at(312, 72)];
    expect(pickSnowBoxes(grid)).toEqual(grid);
  });

  it("orasi ochiq bo'limlar ro'yxat hisoblanmaydi", () => {
    const sections = [at(0, 0), at(0, 84)];
    expect(pickSnowBoxes(sections)).toEqual(sections);
    expect(pickSnowBoxes([])).toEqual([]);
  });

  it("uyum to'ladi va chegaradan oshmaydi", () => {
    const caps = pileCaps(300, 1);
    const h = caps.map(() => 0);
    for (let i = 0; i < 50; i++) landFlake(h, caps, 150, 4);
    expect(h[25]).toBeGreaterThan(0);
    expect(h[0]).toBe(0);
    while (growPile(h, caps, 0.1)) { /* to'lguncha */ }
    expect(Math.max(...h)).toBeLessThanOrEqual(PILE_MAX);
    expect(h[25]).toBeCloseTo(caps[25], 0);
  });
});
