import { describe, it, expect } from "vitest";
import { expensePurpose, kassaFromReason } from "./expensePurpose";

describe("expensePurpose", () => {
  it("Ta'minot sabablari kassani o'zi belgilaydi", () => {
    expect(kassaFromReason("Ta'minot")).toBe("supply");
    expect(kassaFromReason("Ta'minot 2")).toBe("supply2");
    expect(kassaFromReason("Ta`minot 2 Shovkat")).toBe("supply2");
    expect(kassaFromReason("Таъминот")).toBe("supply");
  });
  it("boshqa sabab Ta'minotga o'tmaydi, agar alohida tanlanmagan bo'lsa", () => {
    expect(expensePurpose("B блок қурилиш", "")).toBeNull();
    expect(expensePurpose("Zakaz uchun", "supply")).toBe("supply");
  });
  it("sabab Ta'minot bo'lsa tanlov uni buzmaydi", () => {
    expect(expensePurpose("Ta'minot 2", "supply")).toBe("supply2");
  });
});
