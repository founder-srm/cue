import { describe, expect, test } from "bun:test";
import { enrollmentYear, normalizeEmail, normalizePhone, normalizeRa } from "./formats";

describe("normalizeRa", () => {
  test("cleans up case and surrounding spaces", () => {
    expect(normalizeRa(" ra2511003010001 ")).toBe("RA2511003010001");
  });

  test.each(["RA251100301000", "RA25110030100011", "2511003010001", ""])("refuses %p", (input) => {
    expect(normalizeRa(input)).toBeUndefined();
  });
});

describe("normalizePhone", () => {
  test.each(["9876543210", "+91 98765 43210", "09876543210"])("cleans %p to ten digits", (input) => {
    expect(normalizePhone(input)).toBe("9876543210");
  });

  test.each(["5876543210", "+1 9876543210", "987654321", ""])("refuses %p", (input) => {
    expect(normalizePhone(input)).toBeUndefined();
  });
});

describe("normalizeEmail", () => {
  test("cleans up case and surrounding spaces", () => {
    expect(normalizeEmail(" Asha@Example.com ")).toBe("asha@example.com");
  });

  test.each(["asha", "a@b", "a@@b.com", "a@b..com", "a b@c.com", ""])("refuses %p", (input) => {
    expect(normalizeEmail(input)).toBeUndefined();
  });
});

test("enrollmentYear reads the first two digits", () => {
  expect(enrollmentYear("RA2511003010001")).toBe(2025);
});
