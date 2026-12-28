import { addDays, type EventConfig } from "@cue/config";

/** First and last IST day on which something is allowed. A missing end has no limit. */
export type DayWindow = { first?: string; last?: string };

export function paymentDeadline(config: EventConfig): string {
  return config.paymentDeadline ?? addDays(config.dates.event.start, -1);
}

export function registrationWindow(config: EventConfig): DayWindow {
  return { first: config.dates.registration.start, last: config.dates.registration.end };
}

export function shortlistingWindow(config: EventConfig): DayWindow {
  const last =
    config.pricing.type === "paid" ? paymentDeadline(config) : addDays(config.dates.event.start, -1);
  return { first: config.dates.shortlisting.start, last };
}

export function checkWindow(today: string, { first, last }: DayWindow): "open" | "too_early" | "too_late" {
  if (first !== undefined && today < first) return "too_early";
  if (last !== undefined && today > last) return "too_late";
  return "open";
}
