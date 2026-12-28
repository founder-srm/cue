import { describe, expect, test } from "bun:test";
import { sampleEvent } from "@cue/config/testing";
import { checkWindow, paymentDeadline, registrationWindow, shortlistingWindow } from "./timeline";

const free = sampleEvent();
const paid = sampleEvent({ pricing: { type: "paid", amount: 10000 } });

test("the payment deadline defaults to the day before the event", () => {
  expect(paymentDeadline(paid)).toBe("2027-02-19");
  expect(paymentDeadline({ ...paid, paymentDeadline: "2027-02-17" })).toBe("2027-02-17");
});

test("registration is open on its own dates", () => {
  expect(registrationWindow(free)).toEqual({ first: "2027-02-01", last: "2027-02-10" });
});

test("shortlisting stays open after its own dates", () => {
  expect(shortlistingWindow(free)).toEqual({ first: "2027-02-11", last: "2027-02-19" });
  expect(shortlistingWindow({ ...paid, paymentDeadline: "2027-02-17" })).toEqual({
    first: "2027-02-11",
    last: "2027-02-17",
  });
});

describe("checkWindow", () => {
  const window = { first: "2027-02-11", last: "2027-02-14" };

  test("includes both ends", () => {
    expect(checkWindow("2027-02-10", window)).toBe("too_early");
    expect(checkWindow("2027-02-11", window)).toBe("open");
    expect(checkWindow("2027-02-14", window)).toBe("open");
    expect(checkWindow("2027-02-15", window)).toBe("too_late");
  });

  test("a missing end has no limit", () => {
    expect(checkWindow("1999-01-01", { last: "2027-02-14" })).toBe("open");
    expect(checkWindow("2099-01-01", { first: "2027-02-11" })).toBe("open");
    expect(checkWindow("2027-02-11", {})).toBe("open");
  });
});
