import { expect, test } from "bun:test";
import { addDays, isIsoDate, istDate } from "./dates";

test.each(["2027-02-28", "2028-02-29"])("isIsoDate accepts %p", (value) => {
  expect(isIsoDate(value)).toBe(true);
});

test.each([["2027-02-30"], ["2027-13-01"], ["2027-2-1"], [""], [null], [5]])("isIsoDate refuses %p", (value) => {
  expect(isIsoDate(value)).toBe(false);
});

test("addDays crosses months and years in both directions", () => {
  expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
});

test("istDate changes day at midnight in IST", () => {
  expect(istDate(new Date("2027-02-10T18:29:59Z"))).toBe("2027-02-10");
  expect(istDate(new Date("2027-02-10T18:30:00Z"))).toBe("2027-02-11");
});
