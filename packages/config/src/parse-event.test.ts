import { describe, expect, test } from "bun:test";
import { PRESETS, type FormField } from "./fields";
import { parseEventConfig } from "./parse-event";
import { sampleEvent } from "./testing";

/** Every problem with a config, as "path:code". */
function problems(input: unknown): string[] {
  const parsed = parseEventConfig(input);
  return parsed.ok ? [] : parsed.error.map((issue) => `${issue.path}:${issue.code}`);
}

const having = (overrides: Parameters<typeof sampleEvent>[0]) => problems(sampleEvent(overrides));
const { dates } = sampleEvent();
const idea: FormField = { key: "idea", label: "Project idea", type: "textarea", scope: "team" };

describe("the whole config", () => {
  test("the sample event is valid, and parsing it again changes nothing", () => {
    const first = parseEventConfig(sampleEvent());
    expect(first).toEqual({ ok: true, value: sampleEvent() });
    if (first.ok) expect(parseEventConfig(first.value)).toEqual(first);
  });

  test("something that is not a config is refused without a crash", () => {
    expect(problems(null)).toEqual([":invalid_type"]);
    expect(problems({}).length).toBeGreaterThan(10);
  });

  test("unknown properties are dropped", () => {
    expect(parseEventConfig({ ...sampleEvent(), extra: 1 })).toEqual({ ok: true, value: sampleEvent() });
  });

  test("text is trimmed and contacts are cleaned", () => {
    const parsed = parseEventConfig(
      sampleEvent({ name: " HackFest ", contacts: [{ name: "Asha", email: "Asha@Example.com", phone: "+91 98765 43210" }] }),
    );
    expect(parsed).toEqual({ ok: true, value: sampleEvent() });
  });
});

describe("single properties", () => {
  test("schemaVersion must be the current one", () => {
    expect(problems({ ...sampleEvent(), schemaVersion: 2 })).toEqual(["schemaVersion:invalid_value"]);
  });

  test("text must not be blank", () => {
    for (const key of ["eventId", "name", "tagline", "description", "rules"]) {
      expect(problems({ ...sampleEvent(), [key]: "  " })).toEqual([`${key}:too_small`]);
    }
    expect(having({ faqs: [{ question: "", answer: "Yes" }] })).toEqual(["faqs[0].question:too_small"]);
  });

  test("slugs are lowercase letters, digits and inner hyphens, up to 63 characters", () => {
    for (const slug of ["hack-fest-27", "h", "a".repeat(63)]) expect(having({ slug })).toEqual([]);
    for (const slug of ["", "Hack", "hack fest", "-hack", "hack-", "a".repeat(64)]) {
      expect(having({ slug })).toEqual(["slug:invalid_format"]);
    }
  });

  test("reserved slugs are refused", () => {
    for (const slug of ["accounts", "www"]) expect(having({ slug })).toEqual(["slug:custom"]);
  });

  test("contacts need a name, an email and a phone", () => {
    expect(having({ contacts: [] })).toEqual(["contacts:too_small"]);
    expect(having({ contacts: [{ name: "", email: "x", phone: "1" }] })).toEqual([
      "contacts[0].name:too_small",
      "contacts[0].email:custom",
      "contacts[0].phone:custom",
    ]);
  });

  test("a fee is a whole number of paise, 1 or more", () => {
    expect(having({ pricing: { type: "paid", amount: 1 } })).toEqual([]);
    expect(having({ pricing: { type: "paid", amount: 0 } })).toEqual(["pricing.amount:too_small"]);
    expect(having({ pricing: { type: "paid", amount: 99.5 } })).toEqual(["pricing.amount:invalid_type"]);
  });

  test("the target headcount is a whole number, 1 or more", () => {
    expect(having({ targetHeadcount: 0 })).toEqual(["targetHeadcount:too_small"]);
    expect(having({ targetHeadcount: 1.5 })).toEqual(["targetHeadcount:invalid_type"]);
  });
});

describe("dates", () => {
  test("a range cannot end before it starts", () => {
    expect(having({ dates: { ...dates, registration: { start: "2027-02-11", end: "2027-02-10" } } })).toEqual([
      "dates.registration.end:date_order",
    ]);
    expect(having({ dates: { ...dates, shortlisting: { start: "2027-02-11", end: "2027-02-10" } } })).toEqual([
      "dates.shortlisting.end:date_order",
    ]);
    expect(having({ dates: { ...dates, event: { start: "2027-02-20", end: "2027-02-19" } } })).toEqual([
      "dates.event.end:date_order",
    ]);
  });

  test("shortlisting starts the day after registration ends", () => {
    for (const start of ["2027-02-10", "2027-02-12"]) {
      expect(having({ dates: { ...dates, shortlisting: { start, end: "2027-02-14" } } })).toEqual([
        "dates.shortlisting.start:date_order",
      ]);
    }
  });

  test("shortlisting ends before the event starts", () => {
    const endingOn = (end: string) => having({ dates: { ...dates, shortlisting: { start: "2027-02-11", end } } });
    expect(endingOn("2027-02-19")).toEqual([]);
    expect(endingOn("2027-02-20")).toEqual(["dates.shortlisting.end:date_order"]);
  });

  test("an impossible date is one problem, and other problems are still reported", () => {
    const registration = { start: "2027-02-01", end: "2027-13-01" };
    expect(having({ dates: { ...dates, registration } })).toEqual(["dates.registration.end:invalid_format"]);
    expect(having({ dates: { ...dates, registration }, audience: ["external"] })).toEqual([
      "dates.registration.end:invalid_format",
      "fields:missing_identity",
    ]);
  });

  test("the payment deadline is from the last shortlisting day to the day before the event", () => {
    const dueOn = (paymentDeadline: string) => having({ pricing: { type: "paid", amount: 10000 }, paymentDeadline });
    expect(dueOn("2027-02-13")).toEqual(["paymentDeadline:date_order"]);
    expect(dueOn("2027-02-14")).toEqual([]);
    expect(dueOn("2027-02-19")).toEqual([]);
    expect(dueOn("2027-02-20")).toEqual(["paymentDeadline:date_order"]);
    expect(dueOn("2027-02-30")).toEqual(["paymentDeadline:invalid_format"]);
  });

  test("a free event has no payment deadline", () => {
    expect(having({ paymentDeadline: "2027-02-17" })).toEqual(["paymentDeadline:not_paid"]);
  });
});

describe("participation", () => {
  test("a team has at least 2 members", () => {
    expect(having({ participation: { type: "team", min: 2, max: 2 } })).toEqual([]);
    expect(having({ participation: { type: "team", min: 1, max: 4 } })).toEqual(["participation.min:too_small"]);
  });

  test("the maximum is not below the minimum", () => {
    expect(having({ participation: { type: "both", min: 4, max: 3 } })).toEqual(["participation.max:size_order"]);
  });
});

describe("lists without repeats", () => {
  test("audience", () => {
    expect(having({ audience: [] })).toEqual(["audience:too_small"]);
    expect(having({ audience: ["srm", "srm"] })).toEqual(["audience[1]:duplicate"]);
  });

  test("venues", () => {
    expect(having({ venues: [] })).toEqual(["venues:too_small"]);
    expect(having({ venues: [{ id: "v1", name: "Main Hall" }, { id: "v1", name: "Annexe" }] })).toEqual([
      "venues[1].id:duplicate",
    ]);
  });

  test("question keys", () => {
    expect(having({ fields: [PRESETS.ra, PRESETS.ra] })).toEqual(["fields[1].key:duplicate"]);
  });
});

describe("questions", () => {
  const plus = (...extra: unknown[]) => problems({ ...sampleEvent(), fields: [PRESETS.name, PRESETS.ra, ...extra] });

  test("all presets together are valid", () => {
    expect(having({ audience: ["srm", "external"], fields: Object.values(PRESETS) })).toEqual([]);
  });

  test("there is at least one question", () => {
    expect(having({ fields: [] })).toContain("fields:too_small");
  });

  test("keys start with a letter and use lowercase letters, digits and underscores", () => {
    expect(plus({ ...PRESETS.phone, key: "phone_2" })).toEqual([]);
    for (const key of ["", "2nd", "_x", "Phone", "phone-2"]) {
      expect(plus({ ...PRESETS.phone, key })).toEqual(["fields[2].key:invalid_format"]);
    }
  });

  test("every question has a label and a known type", () => {
    expect(plus({ ...PRESETS.phone, label: " " })).toEqual(["fields[2].label:too_small"]);
    expect(plus({ ...PRESETS.phone, type: "fax" })).toEqual(["fields[2].type:invalid_union"]);
  });

  test("choices need at least two different options", () => {
    const choice = { key: "size", label: "Size", type: "single_choice", scope: "member" };
    expect(plus({ ...choice, options: ["S", "M"] })).toEqual([]);
    expect(plus(choice)).toEqual(["fields[2].options:invalid_type"]);
    expect(plus({ ...choice, options: ["S"] })).toEqual(["fields[2].options:too_small"]);
    expect(plus({ ...choice, options: ["S", "S"] })).toEqual(["fields[2].options:custom"]);
  });

  test("maxLength is a whole number of 1 or more, with no upper limit", () => {
    expect(plus({ ...idea, scope: "member", maxLength: 1_000_000 })).toEqual([]);
    expect(plus({ ...idea, scope: "member", maxLength: 0 })).toEqual(["fields[2].maxLength:too_small"]);
    expect(plus({ ...idea, scope: "member", maxLength: 1.5 })).toEqual(["fields[2].maxLength:invalid_type"]);
  });

  test("a question that nobody would be asked is accepted", () => {
    expect(having({ participation: { type: "solo" }, fields: [PRESETS.ra, idea] })).toEqual([]);
    expect(having({ audience: ["srm"], fields: [PRESETS.ra, PRESETS.college] })).toEqual([]);
  });
});

describe("identity questions", () => {
  test("an event open to SRM asks for the RA number", () => {
    expect(having({ fields: [PRESETS.name] })).toEqual(["fields:missing_identity"]);
  });

  test("an event open to external participants asks for the email", () => {
    expect(having({ audience: ["srm", "external"] })).toEqual(["fields:missing_identity"]);
    expect(having({ audience: ["srm", "external"], fields: [PRESETS.ra, PRESETS.email] })).toEqual([]);
  });

  test("the question must be required, for each member, of the right type and shown to that group", () => {
    const wrong: FormField[] = [
      { ...PRESETS.ra, required: false },
      { ...PRESETS.ra, scope: "team" },
      { ...PRESETS.ra, type: "text" },
      { ...PRESETS.ra, audience: "external" },
    ];
    for (const field of wrong) expect(having({ fields: [field] })).toEqual(["fields:missing_identity"]);
  });
});
