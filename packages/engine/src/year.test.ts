import { expect, test } from "bun:test";
import { defaultYearOfStudy } from "./year";

test.each([
  ["2025-07-31", undefined],
  ["2025-08-01", "1"],
  ["2026-07-31", "1"],
  ["2026-08-01", "2"],
  ["2030-07-31", "5"],
  ["2030-08-01", undefined],
] as [string, string | undefined][])("an RA25 student on %s", (day, year) => {
  expect(defaultYearOfStudy("RA2511003010001", new Date(`${day}T12:00:00+05:30`))).toBe(year);
});

test("the year changes at midnight in IST", () => {
  expect(defaultYearOfStudy("RA2511003010001", new Date("2026-07-31T18:29:59Z"))).toBe("1");
  expect(defaultYearOfStudy("RA2511003010001", new Date("2026-07-31T18:30:00Z"))).toBe("2");
});
