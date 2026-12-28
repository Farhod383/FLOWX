import { describe, it, expect } from "vitest";
import { isDailyTaskEligible as ok, filterByBotScan } from "./dailyTaskEligibility";

describe("isDailyTaskEligible", () => {
  it("keeps active production staff", () => {
    expect(ok({ status: "active", department: "A blok", position: "Payvandchi" })).toBe(true);
  });
  it("excludes inactive employees", () => {
    expect(ok({ status: "inactive", department: "A blok", position: "Payvandchi" })).toBe(false);
  });
  it.each([["HR", ""], ["", "Kadrlar bo'yicha inspektor"], ["Buxgalteriya", ""], ["Marketing", ""], ["Xodimlar bo‘limi", ""], ["", "Snabjenya"], ["Ta’minot", ""], ["", "Qorovul"]])(
    "excludes %s %s", (department, position) => {
      expect(ok({ status: "active", department, position })).toBe(false);
    });
});

import { isDailyTaskEligible as elig2 } from "./dailyTaskEligibility";
import { it as it2, expect as expect2 } from "vitest";
it2("excludes OTK staff but keeps production workers", () => {
  expect2(elig2({ status: "active", department: "", position: "OTK" })).toBe(false);
  expect2(elig2({ status: "active", department: "ОТК", position: "Контролёр" })).toBe(false);
  expect2(elig2({ status: "active", department: "A blok", position: "Payvandchi" })).toBe(true);
});

import { isDailyTaskOrderVisible as vis } from "./dailyTaskEligibility";
describe("isDailyTaskOrderVisible", () => {
  it("hides completed orders", () => expect(vis({ status: "completed" })).toBe(false));
  it("shows pending orders", () => expect(vis({ status: "pending" })).toBe(true));
  it("shows in-progress orders again after reopening", () => expect(vis({ status: "in_progress" })).toBe(true));
});

it2("excludes office staff (department ofis, directors, finance, guards)", () => {
  expect2(elig2({ status: "active", department: "ofis", position: "Sotuv menejeri" })).toBe(false);
  expect2(elig2({ status: "active", department: "ofis", position: "Direktor" })).toBe(false);
  expect2(elig2({ status: "active", department: "", position: "Moliya direktori" })).toBe(false);
  expect2(elig2({ status: "active", department: "", position: "Oxrana" })).toBe(false);
  expect2(elig2({ status: "active", department: "", position: "Kanstruktor" })).toBe(true);
  expect2(elig2({ status: "active", department: "zavod", position: "Payvandchi" })).toBe(true);
});

describe("filterByBotScan", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("faqat skanerlanganlarni qoldiradi", () => {
    expect(filterByBotScan(list, new Set(["a", "c"]), true).map((e) => e.id)).toEqual(["a", "c"]);
  });
  it("hech kim skanerlanmagan bo'lsa bo'sh", () => {
    expect(filterByBotScan(list, new Set(), true)).toEqual([]);
  });
  it("ro'yxat kelmagan yoki filtr o'chirilgan bo'lsa hammasi", () => {
    expect(filterByBotScan(list, null, true)).toHaveLength(3);
    expect(filterByBotScan(list, new Set(["a"]), false)).toHaveLength(3);
  });
});
