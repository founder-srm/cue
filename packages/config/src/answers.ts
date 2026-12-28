import { z } from "zod";
import type { EventConfig } from "./event";
import { DEFAULT_MAX_LENGTH, type Audience, type FormField, type Scope } from "./fields";
import { cleaned, normalizeEmail, normalizePhone, normalizeRa } from "./formats";
import { toIssues } from "./issues";
import { err, ok, type Issue, type Result } from "./result";

export type AnswerValue = string | number | boolean | string[];
export type Answers = Record<string, AnswerValue>;

export function fieldsFor(config: EventConfig, scope: Scope, audience: Audience): FormField[] {
  return config.fields.filter(
    (field) => field.scope === scope && (field.audience === undefined || field.audience === audience),
  );
}

function blankToUndefined(value: unknown): unknown {
  const blank =
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0);
  return blank ? undefined : value;
}

function answerSchema(field: FormField): z.ZodType<AnswerValue> {
  switch (field.type) {
    case "text":
    case "textarea": {
      const max = field.maxLength ?? DEFAULT_MAX_LENGTH[field.type];
      return z.string().trim().max(max, `Must be at most ${max} characters`);
    }
    case "ra_number":
      return cleaned(normalizeRa, "Must be RA and 13 digits");
    case "email":
      return cleaned(normalizeEmail, "Must be an email address");
    case "phone":
      return cleaned(normalizePhone, "Must be an Indian mobile number");
    case "number":
      return z.int();
    case "checkbox":
      return field.required === false ? z.boolean() : z.literal(true, "Must be ticked");
    case "single_choice":
      return z.enum(field.options);
    case "multiple_choice":
      return z
        .array(z.enum(field.options))
        .refine((picked) => new Set(picked).size === picked.length, "Pick each option once")
        .transform((picked) => field.options.filter((option) => picked.includes(option)));
    default: {
      const missed: never = field;
      return missed;
    }
  }
}

function answersSchema(fields: FormField[]) {
  const shape = fields.map((field) => {
    const answer = answerSchema(field);
    return [field.key, z.preprocess(blankToUndefined, field.required === false ? answer.optional() : answer)] as const;
  });
  return z.strictObject(Object.fromEntries(shape));
}

export function checkAnswers(
  fields: FormField[],
  answers: Record<string, unknown>,
  path: string,
): Result<Answers, Issue[]> {
  const sent = Object.assign(Object.create(null), answers);
  const parsed = answersSchema(fields).safeParse(sent, {
    error: (issue) => (issue.input === undefined ? "This question is required" : undefined),
  });
  if (!parsed.success) return err(toIssues(parsed.error, path));
  const answered = Object.entries(parsed.data).filter(([, value]) => value !== undefined);
  return ok(Object.fromEntries(answered) as Answers);
}
