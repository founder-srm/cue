import { describe, expect, test } from "bun:test";
import type { EventConfig } from "@cue/config";
import { sampleEvent } from "@cue/config/testing";
import { transition, type RegistrationEvent, type RegistrationState } from "./transition";

const free = sampleEvent();
const paid = sampleEvent({ pricing: { type: "paid", amount: 10000 }, paymentDeadline: "2027-02-17" });

const STATES: RegistrationState[] = [
  "Draft", "Registered", "NotSelected", "PendingPayment", "PaymentSubmitted",
  "PaymentRejected", "Confirmed", "Expired", "Cancelled", "CheckedIn",
];

const shortlist: RegistrationEvent = { type: "publishResult", outcome: "shortlisted" };
const turnDown: RegistrationEvent = { type: "publishResult", outcome: "notSelected" };
const submit: RegistrationEvent = { type: "submit" };
const submitPayment: RegistrationEvent = { type: "submitPayment" };
const approvePayment: RegistrationEvent = { type: "approvePayment" };
const rejectPayment: RegistrationEvent = { type: "rejectPayment" };
const retryPayment: RegistrationEvent = { type: "retryPayment" };
const expire: RegistrationEvent = { type: "expire" };
const cancel: RegistrationEvent = { type: "cancel" };
const checkIn: RegistrationEvent = { type: "checkIn" };

/** The new state, or the reason code when the move is refused. */
function move(state: RegistrationState, event: RegistrationEvent, config: EventConfig, now: string): string {
  const at = new Date(now.length === 10 ? `${now}T12:00:00+05:30` : now);
  const result = transition(state, event, { config, now: at });
  return result.ok ? result.value : result.error.code;
}

type Row = { event: RegistrationEvent; day: string; moves: Partial<Record<RegistrationState, RegistrationState>> };

/** Every allowed move of a paid event, on a day when it is allowed. */
const TABLE: Row[] = [
  { event: submit, day: "2027-02-05", moves: { Draft: "Registered" } },
  { event: shortlist, day: "2027-02-12", moves: { Registered: "PendingPayment" } },
  { event: turnDown, day: "2027-02-12", moves: { Registered: "NotSelected" } },
  { event: submitPayment, day: "2027-02-15", moves: { PendingPayment: "PaymentSubmitted" } },
  { event: approvePayment, day: "2027-02-15", moves: { PaymentSubmitted: "Confirmed" } },
  { event: rejectPayment, day: "2027-02-15", moves: { PaymentSubmitted: "PaymentRejected" } },
  { event: retryPayment, day: "2027-02-15", moves: { PaymentRejected: "PendingPayment" } },
  { event: expire, day: "2027-02-18", moves: { PendingPayment: "Expired", PaymentRejected: "Expired" } },
  { event: cancel, day: "2027-02-18", moves: { Confirmed: "Cancelled" } },
  { event: checkIn, day: "2027-02-20", moves: { Confirmed: "CheckedIn" } },
];

describe("which moves exist", () => {
  for (const { event, day, moves } of TABLE) {
    const name = event.type === "publishResult" ? `${event.type} (${event.outcome})` : event.type;
    test(`${name} works only from ${Object.keys(moves).join(" and ")}`, () => {
      for (const state of STATES) expect(move(state, event, paid, day)).toBe(moves[state] ?? "move_not_allowed");
    });
  }

  test("a free event confirms shortlisted people at once", () => {
    expect(move("Registered", shortlist, free, "2027-02-12")).toBe("Confirmed");
  });

  test.each(["NotSelected", "Expired", "Cancelled", "CheckedIn"] as const)("%s has no way out", (state) => {
    for (const { event, day } of TABLE) expect(move(state, event, paid, day)).toBe("move_not_allowed");
  });

  test("a refusal says what was tried", () => {
    expect(transition("Draft", approvePayment, { config: paid, now: new Date("2027-02-15T12:00:00Z") })).toEqual({
      ok: false,
      error: { code: "move_not_allowed", state: "Draft", event: "approvePayment" },
    });
  });

  test("the state is checked before the date", () => {
    expect(move("Confirmed", submit, paid, "2020-01-01")).toBe("move_not_allowed");
  });
});

describe("when moves are allowed", () => {
  test("registration opens and closes on its dates", () => {
    expect(move("Draft", submit, free, "2027-01-31")).toBe("too_early");
    expect(move("Draft", submit, free, "2027-02-01")).toBe("Registered");
    expect(move("Draft", submit, free, "2027-02-10")).toBe("Registered");
    expect(move("Draft", submit, free, "2027-02-11")).toBe("too_late");
  });

  test("shortlisting for a free event runs until the day before it", () => {
    expect(move("Registered", shortlist, free, "2027-02-10")).toBe("too_early");
    expect(move("Registered", shortlist, free, "2027-02-19")).toBe("Confirmed");
    expect(move("Registered", shortlist, free, "2027-02-20")).toBe("too_late");
  });

  test("shortlisting for a paid event runs through the payment deadline", () => {
    expect(move("Registered", shortlist, paid, "2027-02-17")).toBe("PendingPayment");
    expect(move("Registered", shortlist, paid, "2027-02-18")).toBe("too_late");
  });

  test("people can be turned down from the first shortlisting day, with no end", () => {
    expect(move("Registered", turnDown, paid, "2027-02-10")).toBe("too_early");
    expect(move("Registered", turnDown, paid, "2027-02-11")).toBe("NotSelected");
    expect(move("Registered", turnDown, paid, "2027-02-25")).toBe("NotSelected");
  });

  test("payment closes at midnight IST after the deadline day", () => {
    expect(move("PendingPayment", submitPayment, paid, "2027-02-17T23:59:59+05:30")).toBe("PaymentSubmitted");
    expect(move("PendingPayment", submitPayment, paid, "2027-02-18T00:00:00+05:30")).toBe("too_late");
  });

  test("unpaid registrations expire only after the deadline day", () => {
    expect(move("PendingPayment", expire, paid, "2027-02-17")).toBe("too_early");
    expect(move("PendingPayment", expire, paid, "2027-02-18")).toBe("Expired");
  });

  test("proof can be reviewed after the deadline, but not sent again", () => {
    expect(move("PaymentSubmitted", approvePayment, paid, "2027-02-18")).toBe("Confirmed");
    expect(move("PaymentSubmitted", rejectPayment, paid, "2027-02-18")).toBe("PaymentRejected");
    expect(move("PaymentRejected", retryPayment, paid, "2027-02-17")).toBe("PendingPayment");
    expect(move("PaymentRejected", retryPayment, paid, "2027-02-18")).toBe("too_late");
  });

  test("check-in is open on the event days only", () => {
    expect(move("Confirmed", checkIn, free, "2027-02-19")).toBe("too_early");
    expect(move("Confirmed", checkIn, free, "2027-02-20")).toBe("CheckedIn");
    expect(move("Confirmed", checkIn, free, "2027-02-21")).toBe("CheckedIn");
    expect(move("Confirmed", checkIn, free, "2027-02-22")).toBe("too_late");
  });
});
