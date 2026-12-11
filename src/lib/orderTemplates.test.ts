import { describe, expect, it } from "vitest";
import { latinize, searchKey } from "./orderTemplates";

describe("orderTemplates qidiruv", () => {
  it("kirillni lotinga o'giradi", () => {
    expect(latinize("Ассенизатор-6куб Faw Tiger V")).toBe("assenizator-6kub faw tiger v");
  });
  it("qo'sh harf va apostrofsiz kalit", () => {
    expect(searchKey("Ассенизатор")).toBe("asenizator");
    expect(searchKey("assenizator")).toBe(searchKey("Ассенизатор"));
    expect(searchKey("Yo'ldoshov")).toBe("yoldoshov");
  });
});
