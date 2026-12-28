import { describe, expect, test } from "bun:test";
import { parseEventConfig, PRESETS, type EventConfig } from "@cue/config";
import { sampleEvent } from "@cue/config/testing";
import { checkEntry, transition, type Entry, type RegistrationEvent, type RegistrationState } from "./index";

// Registration runs from 1 to 10 February, shortlisting from 11 to 14, and the event is on 20 and 21.
const team = { participation: { type: "team", min: 2, max: 4 } } as const;
const paid = { pricing: { type: "paid", amount: 10000 }, paymentDeadline: "2027-02-17" } as const;

const shortlist: RegistrationEvent = { type: "publishResult", outcome: "shortlisted" };

/** A day in February 2027, what happens on it, and the state it should lead to. */
type Step = [day: number, event: RegistrationEvent, expected: RegistrationState];

const submitted: Step = [5, { type: "submit" }, "Registered"];
const confirmed: Step[] = [submitted, [14, shortlist, "Confirmed"]];
const awaitingPayment: Step[] = [submitted, [14, shortlist, "PendingPayment"]];
const proofSent: Step[] = [...awaitingPayment, [15, { type: "submitPayment" }, "PaymentSubmitted"]];

function open(overrides: Partial<EventConfig>): EventConfig {
  const parsed = parseEventConfig(sampleEvent(overrides));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.error));
  return parsed.value;
}

/** Checks an entry for the event, then walks it through the steps, starting from Draft. */
function walk(config: EventConfig, steps: Step[]) {
  const kind = config.participation.type === "team" ? "team" : "solo";
  const members: Entry["members"] = (kind === "team" ? [1, 2] : [1]).map((n) => ({
    audience: "srm",
    answers: { [PRESETS.name.key]: "Asha", [PRESETS.ra.key]: `RA251100301000${n}` },
  }));
  expect(checkEntry(config, { kind, members, teamAnswers: {} })).toMatchObject({ ok: true });

  let state: RegistrationState = "Draft";
  for (const [day, event, expected] of steps) {
    const now = new Date(`2027-02-${String(day).padStart(2, "0")}T12:00:00+05:30`);
    expect(transition(state, event, { config, now })).toEqual({ ok: true, value: expected });
    state = expected;
  }
}

describe("a registration from start to finish", () => {
  test("solo, free", () => {
    walk(open({}), [...confirmed, [20, { type: "checkIn" }, "CheckedIn"]]);
  });

  test("solo, paid", () => {
    walk(open(paid), [...proofSent, [18, { type: "approvePayment" }, "Confirmed"]]);
  });

  test("team, free, drops out", () => {
    walk(open(team), [...confirmed, [16, { type: "cancel" }, "Cancelled"]]);
  });

  test("team, paid, with a second try at paying", () => {
    walk(open({ ...team, ...paid }), [
      ...proofSent,
      [16, { type: "rejectPayment" }, "PaymentRejected"],
      [16, { type: "retryPayment" }, "PendingPayment"],
      [17, { type: "submitPayment" }, "PaymentSubmitted"],
      [18, { type: "approvePayment" }, "Confirmed"],
    ]);
  });

  test("paid, never pays", () => {
    walk(open(paid), [...awaitingPayment, [18, { type: "expire" }, "Expired"]]);
  });

  test("paid, rejected after the deadline", () => {
    walk(open(paid), [
      ...proofSent,
      [18, { type: "rejectPayment" }, "PaymentRejected"],
      [18, { type: "expire" }, "Expired"],
    ]);
  });

  test("someone cancels, and another person is shortlisted after the shortlisting dates", () => {
    const config = open(paid);
    walk(config, [...proofSent, [15, { type: "approvePayment" }, "Confirmed"], [16, { type: "cancel" }, "Cancelled"]]);
    walk(config, [submitted, [16, shortlist, "PendingPayment"], [17, { type: "submitPayment" }, "PaymentSubmitted"]]);
  });
});
