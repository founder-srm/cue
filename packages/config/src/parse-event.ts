import type { z } from "zod";
import { addDays, isIsoDate } from "./dates";
import { eventShape, type EventConfig } from "./event";
import { toIssues } from "./issues";
import { err, ok, type Issue, type Result } from "./result";

type Report = (path: (string | number)[], code: string, message: string) => void;

function checkDates({ dates, pricing, paymentDeadline }: EventConfig, report: Report) {
  const { registration, shortlisting, event } = dates;
  const days = [registration, shortlisting, event].flatMap(({ start, end }) => [start, end]);
  if (paymentDeadline !== undefined) days.push(paymentDeadline);
  // Zod has already reported a badly written date, and addDays would throw on one.
  if (!days.every(isIsoDate)) return;

  for (const [name, range] of Object.entries(dates)) {
    if (range.end < range.start) report(["dates", name, "end"], "date_order", "Must not be before the start");
  }
  if (shortlisting.start !== addDays(registration.end, 1)) {
    report(["dates", "shortlisting", "start"], "date_order", "Must be the day after registration ends");
  }
  if (shortlisting.end >= event.start) {
    report(["dates", "shortlisting", "end"], "date_order", "Must be before the event starts");
  }
  if (paymentDeadline === undefined) return;
  if (pricing.type === "free") {
    report(["paymentDeadline"], "not_paid", "A free event has no payment deadline");
  } else if (paymentDeadline < shortlisting.end || paymentDeadline >= event.start) {
    report(["paymentDeadline"], "date_order", "Must be from the last shortlisting day to the day before the event");
  }
}

function checkRepeats(values: string[], pathOf: (index: number) => (string | number)[], report: Report) {
  values.forEach((value, index) => {
    if (values.indexOf(value) !== index) report(pathOf(index), "duplicate", `"${value}" is used twice`);
  });
}

const IDENTITY = { srm: { key: "ra", type: "ra_number" }, external: { key: "email", type: "email" } } as const;

function checkIdentity({ audience, fields }: EventConfig, report: Report) {
  for (const group of audience) {
    const { key, type } = IDENTITY[group];
    const found = fields.some(
      (field) =>
        field.key === key &&
        field.type === type &&
        field.scope === "member" &&
        field.required !== false &&
        (field.audience ?? group) === group,
    );
    if (!found) report(["fields"], "missing_identity", `Needs a required "${key}" question for ${group} members`);
  }
}

const eventSchema = eventShape.superRefine((config, ctx) => {
  const report: Report = (path, code, message) => {
    ctx.addIssue({ code: "custom", path, message, params: { code } });
  };
  const { participation } = config;
  if (participation.type !== "solo" && participation.max < participation.min) {
    report(["participation", "max"], "size_order", "Must not be less than the minimum");
  }
  checkDates(config, report);
  checkRepeats(config.audience, (index) => ["audience", index], report);
  checkRepeats(config.venues.map((venue) => venue.id), (index) => ["venues", index, "id"], report);
  checkRepeats(config.fields.map((field) => field.key), (index) => ["fields", index, "key"], report);
  checkIdentity(config, report);
}) satisfies z.ZodType<EventConfig>;

export function parseEventConfig(input: unknown): Result<EventConfig, Issue[]> {
  const parsed = eventSchema.safeParse(input);
  return parsed.success ? ok(parsed.data) : err(toIssues(parsed.error));
}
