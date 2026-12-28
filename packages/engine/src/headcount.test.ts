import { expect, test } from "bun:test";
import { headcount } from "./headcount";
import type { RegistrationState } from "./transition";

const count = (state: RegistrationState, picked: boolean) => headcount([{ state, memberCount: 4, picked }]);

test("counts people, not teams", () => {
  expect(
    headcount([
      { state: "Registered", memberCount: 4, picked: true },
      { state: "Confirmed", memberCount: 1, picked: true },
    ]),
  ).toBe(5);
});

test("a registration counts once it is picked, even before publishing", () => {
  expect(count("Registered", true)).toBe(4);
  expect(count("Registered", false)).toBe(0);
});

test.each(["PendingPayment", "PaymentSubmitted", "PaymentRejected", "Confirmed", "CheckedIn"] as const)(
  "%s always counts",
  (state) => {
    expect([count(state, true), count(state, false)]).toEqual([4, 4]);
  },
);

test.each(["Draft", "NotSelected", "Expired", "Cancelled"] as const)("%s never counts", (state) => {
  expect([count(state, true), count(state, false)]).toEqual([0, 0]);
});

test("an empty list gives 0", () => {
  expect(headcount([])).toBe(0);
});
