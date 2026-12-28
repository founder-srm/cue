import { describe, expect, test } from "bun:test";
import { checkAnswers, fieldsFor } from "./answers";
import { PRESETS, type FormField } from "./fields";
import { sampleEvent } from "./testing";

/** Checks one answer to one question. Returns the cleaned answer, or the problem's message. */
function answer(field: FormField, value: unknown) {
  const checked = checkAnswers([field], { [field.key]: value }, "answers");
  if (checked.ok) return { value: checked.value[field.key] };
  expect(checked.error.every((issue) => issue.path.startsWith(`answers.${field.key}`))).toBe(true);
  return { problem: checked.error[0]?.message };
}

const refused = { problem: expect.any(String) };
const unanswered = { problem: "This question is required" };

const base = { key: "q", label: "Question", scope: "member" } as const;
const text: FormField = { ...base, type: "text" };
const textarea: FormField = { ...base, type: "textarea" };
const number: FormField = { ...base, type: "number" };
const checkbox: FormField = { ...base, type: "checkbox" };
const single: FormField = { ...base, type: "single_choice", options: ["S", "M", "L"] };
const multiple: FormField = { ...base, type: "multiple_choice", options: ["S", "M", "L"] };

describe("fieldsFor", () => {
  const idea: FormField = { key: "idea", label: "Project idea", type: "textarea", scope: "team" };
  const config = sampleEvent({ fields: [PRESETS.name, PRESETS.ra, PRESETS.college, idea] });

  test("leaves out questions for the other audience and scope", () => {
    expect(fieldsFor(config, "member", "srm")).toEqual([PRESETS.name, PRESETS.ra]);
    expect(fieldsFor(config, "member", "external")).toEqual([PRESETS.name, PRESETS.college]);
    expect(fieldsFor(config, "team", "srm")).toEqual([idea]);
  });
});

describe("each question type", () => {
  test("text and textarea", () => {
    expect(answer(text, " hi ")).toEqual({ value: "hi" });
    expect(answer(text, 5)).toEqual(refused);
    expect(answer(textarea, " a\nb ")).toEqual({ value: "a\nb" });
    expect(answer(textarea, ["a"])).toEqual(refused);
  });

  test("RA number, email and phone are cleaned", () => {
    expect(answer({ ...base, type: "ra_number" }, "ra2511003010001")).toEqual({ value: "RA2511003010001" });
    expect(answer({ ...base, type: "ra_number" }, "RA1")).toEqual(refused);
    expect(answer({ ...base, type: "email" }, "Asha@Example.com")).toEqual({ value: "asha@example.com" });
    expect(answer({ ...base, type: "email" }, "asha")).toEqual(refused);
    expect(answer({ ...base, type: "phone" }, "+91 98765 43210")).toEqual({ value: "9876543210" });
    expect(answer({ ...base, type: "phone" }, "123")).toEqual(refused);
  });

  test("number is a whole number, and 0 is an answer", () => {
    expect(answer(number, 3)).toEqual({ value: 3 });
    expect(answer(number, 0)).toEqual({ value: 0 });
    expect(answer(number, 1.5)).toEqual(refused);
    expect(answer(number, "3")).toEqual(refused);
  });

  test("a required checkbox must be ticked", () => {
    expect(answer(checkbox, true)).toEqual({ value: true });
    expect(answer(checkbox, false)).toEqual({ problem: "Must be ticked" });
    expect(answer({ ...checkbox, required: false }, false)).toEqual({ value: false });
    expect(answer(checkbox, "yes")).toEqual(refused);
  });

  test("single choice is one of the options", () => {
    expect(answer(single, "M")).toEqual({ value: "M" });
    expect(answer(single, "XL")).toEqual(refused);
  });

  test("multiple choice is a list of different options, returned in their order", () => {
    expect(answer(multiple, ["L", "S"])).toEqual({ value: ["S", "L"] });
    expect(answer(multiple, ["S", "S"])).toEqual(refused);
    expect(answer(multiple, ["XL"])).toEqual(refused);
    expect(answer(multiple, "S")).toEqual(refused);
  });
});

describe("text length", () => {
  test.each([
    ["the text default", text, 200],
    ["the textarea default", textarea, 2000],
    ["a shorter limit", { ...text, maxLength: 5 }, 5],
    ["a longer limit", { ...text, maxLength: 9000 }, 9000],
  ] as [string, FormField, number][])("%s", (_, field, max) => {
    expect(answer(field, "x".repeat(max))).toEqual({ value: "x".repeat(max) });
    expect(answer(field, ` ${"x".repeat(max)} `)).toEqual({ value: "x".repeat(max) });
    expect(answer(field, "x".repeat(max + 1))).toEqual({ problem: `Must be at most ${max} characters` });
  });
});

describe("unanswered questions", () => {
  test.each([[undefined], [null], [""], ["  "], [[]]])("%p is a problem on a required question", (blank) => {
    for (const field of [text, number, single, multiple]) expect(answer(field, blank)).toEqual(unanswered);
  });

  test.each([[undefined], [null], [""], ["  "], [[]]])("%p is left out for an optional question", (blank) => {
    for (const field of [text, number, checkbox, single, multiple]) {
      expect(checkAnswers([{ ...field, required: false }], { q: blank }, "answers")).toEqual({ ok: true, value: {} });
    }
  });
});

describe("the whole form", () => {
  test("every problem is reported at once, with the path in front", () => {
    const checked = checkAnswers([PRESETS.name, PRESETS.ra], { ra: "RA1" }, "members[0].answers");
    expect(checked.ok ? [] : checked.error.map((issue) => issue.path)).toEqual([
      "members[0].answers.name",
      "members[0].answers.ra",
    ]);
  });

  test("an answer to a question that is not on the form is refused", () => {
    expect(checkAnswers([text], { q: "hi", other: 1 }, "answers")).toMatchObject({
      ok: false,
      error: [{ path: "answers", code: "unrecognized_keys" }],
    });
  });

  test("a key that every object already has is not mistaken for an answer", () => {
    const field: FormField = { ...text, key: "constructor" };
    expect(checkAnswers([{ ...field, required: false }], {}, "answers")).toEqual({ ok: true, value: {} });
    expect(answer(field, undefined)).toEqual(unanswered);
    expect(checkAnswers([field], { constructor: "hi" }, "answers").ok).toBe(true);
  });
});
