import { addDays, err, istDate, ok, type EventConfig, type Result } from "@cue/config";
import { checkWindow, paymentDeadline, registrationWindow, shortlistingWindow, type DayWindow } from "./timeline";

export type RegistrationState =
  | "Draft"
  | "Registered"
  | "NotSelected"
  | "PendingPayment"
  | "PaymentSubmitted"
  | "PaymentRejected"
  | "Confirmed"
  | "Expired"
  | "Cancelled"
  | "CheckedIn";

export type RegistrationEvent =
  | { type: "publishResult"; outcome: "shortlisted" | "notSelected" }
  | {
      type:
        | "submit"
        | "submitPayment"
        | "approvePayment"
        | "rejectPayment"
        | "retryPayment"
        | "expire"
        | "cancel"
        | "checkIn";
    };

export type TransitionError = {
  code: "move_not_allowed" | "too_early" | "too_late";
  state: RegistrationState;
  event: RegistrationEvent["type"];
};

type Rule = {
  from: readonly RegistrationState[];
  to: (config: EventConfig) => RegistrationState;
  window?: (config: EventConfig) => DayWindow;
};

const untilDeadline = (config: EventConfig): DayWindow => ({ last: paymentDeadline(config) });

const RULES = {
  submit: { from: ["Draft"], to: () => "Registered", window: registrationWindow },
  shortlisted: {
    from: ["Registered"],
    to: (config) => (config.pricing.type === "paid" ? "PendingPayment" : "Confirmed"),
    window: shortlistingWindow,
  },
  notSelected: {
    from: ["Registered"],
    to: () => "NotSelected",
    window: (config) => ({ first: config.dates.shortlisting.start }),
  },
  submitPayment: { from: ["PendingPayment"], to: () => "PaymentSubmitted", window: untilDeadline },
  approvePayment: { from: ["PaymentSubmitted"], to: () => "Confirmed" },
  rejectPayment: { from: ["PaymentSubmitted"], to: () => "PaymentRejected" },
  retryPayment: { from: ["PaymentRejected"], to: () => "PendingPayment", window: untilDeadline },
  expire: {
    from: ["PendingPayment", "PaymentRejected"],
    to: () => "Expired",
    window: (config) => ({ first: addDays(paymentDeadline(config), 1) }),
  },
  cancel: { from: ["Confirmed"], to: () => "Cancelled" },
  checkIn: {
    from: ["Confirmed"],
    to: () => "CheckedIn",
    window: (config) => ({ first: config.dates.event.start, last: config.dates.event.end }),
  },
} satisfies Record<string, Rule>;

export function transition(
  state: RegistrationState,
  event: RegistrationEvent,
  { config, now }: { config: EventConfig; now: Date },
): Result<RegistrationState, TransitionError> {
  const rule: Rule = RULES[event.type === "publishResult" ? event.outcome : event.type];
  if (!rule.from.includes(state)) return err({ code: "move_not_allowed", state, event: event.type });
  const position = checkWindow(istDate(now), rule.window?.(config) ?? {});
  if (position !== "open") return err({ code: position, state, event: event.type });
  return ok(rule.to(config));
}
