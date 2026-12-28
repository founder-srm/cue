import { z } from "zod";
import { AUDIENCES, fieldSchema, requiredText } from "./fields";
import { cleaned, normalizeEmail, normalizePhone } from "./formats";

export const CONFIG_SCHEMA_VERSION = 1;

const RESERVED_SLUGS = ["accounts", "www"];

const dateRange = z.object({ start: z.iso.date(), end: z.iso.date() });
const teamSize = z.int().min(2, "A team has at least 2 members");

export const eventShape = z.object({
  schemaVersion: z.literal(CONFIG_SCHEMA_VERSION),
  eventId: requiredText,
  slug: z
    .string()
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, "Use lowercase letters, digits and hyphens, at most 63 characters")
    .refine((slug) => !RESERVED_SLUGS.includes(slug), "This slug is reserved"),
  name: requiredText,
  tagline: requiredText,
  description: requiredText,
  rules: requiredText,
  faqs: z.array(z.object({ question: requiredText, answer: requiredText })),
  contacts: z
    .array(
      z.object({
        name: requiredText,
        email: cleaned(normalizeEmail, "Must be an email address"),
        phone: cleaned(normalizePhone, "Must be an Indian mobile number"),
      }),
    )
    .min(1, "Needs at least one contact"),
  dates: z.object({ registration: dateRange, shortlisting: dateRange, event: dateRange }),
  participation: z.discriminatedUnion("type", [
    z.object({ type: z.literal("solo") }),
    z.object({ type: z.enum(["team", "both"]), min: teamSize, max: teamSize }),
  ]),
  audience: z.array(z.enum(AUDIENCES)).min(1, "Needs at least one audience"),
  pricing: z.discriminatedUnion("type", [
    z.object({ type: z.literal("free") }),
    z.object({ type: z.literal("paid"), amount: z.int().min(1, "Must be at least 1 paisa") }),
  ]),
  paymentDeadline: z.iso.date().optional(),
  targetHeadcount: z.int().min(1),
  venues: z.array(z.object({ id: requiredText, name: requiredText })).min(1, "Needs at least one venue"),
  fields: z.array(fieldSchema).min(1, "Needs at least one question"),
});

export type EventConfig = z.infer<typeof eventShape>;

export function defineEvent(config: EventConfig): EventConfig {
  return config;
}
