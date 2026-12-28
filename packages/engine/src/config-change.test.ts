import { describe, expect, test } from "bun:test";
import { PRESETS, type EventConfig, type FormField } from "@cue/config";
import { sampleEvent } from "@cue/config/testing";
import { checkConfigChange } from "./config-change";

const idea: FormField = { key: "idea", label: "Project idea", type: "textarea", scope: "team" };
const size: FormField = { key: "size", label: "Size", type: "single_choice", options: ["S", "M"], scope: "member" };
const before = sampleEvent({
  participation: { type: "both", min: 2, max: 4 },
  audience: ["srm", "external"],
  pricing: { type: "paid", amount: 10000 },
  fields: [PRESETS.name, PRESETS.ra, PRESETS.email, idea, size],
});

/** The overridden edits, or every problem as "path:code". */
function change(edit: Partial<EventConfig>, registrationOpened: boolean, override = false): string[] {
  const checked = checkConfigChange(before, { ...before, ...edit }, { registrationOpened, override });
  return checked.ok ? checked.value.overridden : checked.error.map((issue) => `${issue.path}:${issue.code}`);
}

const withField = (key: string, edit: object) =>
  before.fields.map((field) => (field.key === key ? ({ ...field, ...edit } as FormField) : field));

describe("edits that need an override once registration opens", () => {
  test.each([
    ["team size", { participation: { type: "both", min: 2, max: 5 } }, "participation"],
    ["solo or team", { participation: { type: "solo" } }, "participation"],
    ["free or paid", { pricing: { type: "free" } }, "pricing.type"],
    ["audience", { audience: ["srm"] }, "audience"],
    ["removing a question", { fields: before.fields.filter((field) => field !== idea) }, "fields.idea"],
    ["a question's label", { fields: withField("idea", { label: "Plan" }) }, "fields.idea"],
    ["a question's type", { fields: withField("idea", { type: "text" }) }, "fields.idea"],
    ["a question's scope", { fields: withField("idea", { scope: "member" }) }, "fields.idea"],
    ["a question's audience", { fields: withField("idea", { audience: "srm" }) }, "fields.idea"],
    ["making a question optional", { fields: withField("idea", { required: false }) }, "fields.idea"],
    ["a question's maxLength", { fields: withField("idea", { maxLength: 3000 }) }, "fields.idea"],
    ["a question's options", { fields: withField("size", { options: ["S", "M", "L"] }) }, "fields.size"],
  ] as [string, Partial<EventConfig>, string][])("%s", (_, edit, path) => {
    expect(change(edit, false)).toEqual([]);
    expect(change(edit, true)).toEqual([`${path}:needs_override`]);
    expect(change(edit, true, true)).toEqual([path]);
  });

  test("each one is reported", () => {
    const edit: Partial<EventConfig> = { pricing: { type: "free" }, audience: ["srm"] };
    expect(change(edit, true)).toEqual(["pricing.type:needs_override", "audience:needs_override"]);
    expect(change(edit, true, true)).toEqual(["pricing.type", "audience"]);
  });
});

test("the event ID and slug never change, even with an override", () => {
  for (const opened of [false, true]) {
    expect(change({ slug: "other" }, opened, true)).toEqual(["slug:locked"]);
    expect(change({ eventId: "evt_2" }, opened, true)).toEqual(["eventId:locked"]);
  }
});

describe("edits that are always allowed", () => {
  test.each([
    ["nothing", {}],
    ["a new question", { fields: [...before.fields, PRESETS.phone] }],
    ["the fee", { pricing: { type: "paid", amount: 20000 } }],
    ["dates", { dates: { ...before.dates, event: { start: "2027-02-25", end: "2027-02-26" } } }],
    ["venues", { venues: [{ id: "v2", name: "Annexe" }] }],
    ["target headcount", { targetHeadcount: 1 }],
    ["description", { description: "New text" }],
    ["the order of questions and audiences", { fields: [...before.fields].reverse(), audience: ["external", "srm"] }],
    ["spelling out required", { fields: withField("idea", { required: true }) }],
    ["spelling out the default maxLength", { fields: withField("idea", { maxLength: 2000 }) }],
  ] as [string, Partial<EventConfig>][])("%s", (_, edit) => {
    expect(change(edit, true)).toEqual([]);
  });
});
