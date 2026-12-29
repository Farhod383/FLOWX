import { describe, expect, it } from "vitest";
import { isCurrencyExchange } from "./currencyExchange";

describe("isCurrencyExchange", () => {
  it("kassada uchragan yozilishlarni taniydi", () => {
    for (const s of ["Valyuta almashtirish", "Валюта айрибошлаш", "Валюта алиштириш", "Валюта айрибошланди", " валюта алиштирилди "])
      expect(isCurrencyExchange(s), s).toBe(true);
  });
  it("boshqa sabab va manbalarga tegmaydi", () => {
    for (const s of ["", "Рахбарият", "Zapchast", "Ta'minot 2", "Валюта", "Мотор алиштирилди"])
      expect(isCurrencyExchange(s), s).toBe(false);
  });
});
