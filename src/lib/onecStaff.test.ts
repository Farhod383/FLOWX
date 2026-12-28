import { describe, expect, it } from "vitest";
import { similarity, suggestLinks } from "./onecStaff";

const erp = (...n: string[]) => n.map((name, i) => ({ id: `e${i}`, name, code: `MCT${i}` }));
const onec = (...n: string[]) => n.map((name, i) => ({ ref: `r${i}`, name }));

describe("1C UNF ↔ ERP xodim taklifi", () => {
  it.each([
    ["SATVALDIYEV JAXONGIR TAPILOVICH", "Sotvaldiyev Jaxongir"],
    ["YERKAMOV BAXODIR USKANOVICH", "Erkamov Boxodir"],
    ["YULDASHEV BILOLXO‘JA SAID O‘G‘LI", "Yoldashev Bilolxoʻja"],
    ["XOSHIMBAYEV G‘AYRAT (ВРЕМ)", "Xoshimboyev G'ayrat"],
    ["TURABOV XUSNIDDINBEK XUSAYINBEK O‘G‘LI", "Turobov Xusniddin"],
  ])("%s ~ %s", (a, b) => expect(similarity(a, b)).toBeGreaterThanOrEqual(0.8));

  it("aka-ukani adashtirmaydi: har kim o'ziga", () => {
    const s = suggestLinks(onec("MAVZUROV XUSAN D", "MAVZUROV DAVRONBEK S"), erp("Mavzurov Xasan", "Mavzurov Xusan", "Mavzurov Davron"));
    expect(s.r0?.name).toBe("Mavzurov Xusan");
    expect(s.r1?.name).toBe("Mavzurov Davron");
  });
  it("teng o'xshash ikki nomzodda taklif bermaydi", () => {
    expect(suggestLinks(onec("YULDASHEV ELYOR K"), erp("Yuldashev Elyor", "Yo'ldashev Elyor"))).toEqual({});
  });
  it("begona odamni taklif qilmaydi", () => {
    expect(suggestLinks(onec("AYTMATOV ALIBEK (ВРЕМ)"), erp("Alibayev Bibit", "Atabayev Sayfiddin"))).toEqual({});
  });
});
