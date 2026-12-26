import { describe, expect, it } from "vitest";
import { suggestStage, type StageOption } from "./dailyTaskStage";

const mk = (names: string[], done: string[] = []): StageOption[] =>
  names.map((name, i) => ({ id: String(i), name, stage_order: i + 1, status: done.includes(name) ? "completed" : "pending" }));
const SEL = ["Chizma chizish", "Zagatovka", "Zborka", "Svarka", "Elektrika", "kraska", "Furgon ichini obshifka qilish", "Gabarit chiroqlarini ornatish",
  "aksasuarlarini ornatish", "Suv bilan ispitaniya 3 marta 1 soatdan suv sepilib germetikligi tekshirilsin", "Birka o'rnatish"];

describe("topshiriq matni → bosqich", () => {
  // Matnlar jonli bazadagi haqiqiy topshiriqlardan
  it.each([
    ["Cizmasi", "Chizma chizish"], ["Zagatovkalari", "Zagatovka"], ["Detallari", "Zagatovka"], ["Sborkasi", "Zborka"], ["Butka sborka", "Zborka"],
    ["Tom obvarka", "Svarka"], ["Elektrika", "Elektrika"], ["Butka sepiw", "kraska"], ["Kraskaga tayyorlaw i sepiw", "kraska"],
    ["Obwivkalari germetika", "Furgon ichini obshifka qilish"], ["Birka o’rnatish", "Birka o'rnatish"],
  ])("%s → %s", (title, stage) => expect(suggestStage(title, mk(SEL))?.name).toBe(stage));
  it("mos kelmasa taxmin qilmaydi", () => {
    for (const t of ["Supurgi", "110", "Yon tomonlari", ""]) expect(suggestStage(t, mk(SEL))).toBeNull();
  });
  it("tugagan bosqichni taklif qilmaydi", () => expect(suggestStage("Sborkasi", mk(SEL, ["Zborka"]))).toBeNull());
  it("bir turdagi bosqichlardan so'zi mosini tanlaydi", () => {
    const s = mk(["svarka", "svarka bochka", "svarka truba sistema"]);
    expect(suggestStage("Bochka obvarka", s)?.name).toBe("svarka bochka");
    expect(suggestStage("Obvarkasi", s)?.name).toBe("svarka");
  });
});
