import { z } from "zod";

export const AUDIENCES = ["srm", "external"] as const;
export type Audience = (typeof AUDIENCES)[number];

export const SCOPES = ["member", "team"] as const;
export type Scope = (typeof SCOPES)[number];

export const DEFAULT_MAX_LENGTH = { text: 200, textarea: 2000 } as const;

export const requiredText = z.string().trim().min(1, "Must not be empty");

const base = {
  key: z.string().regex(/^[a-z][a-z0-9_]*$/, "Use lowercase letters, digits and underscores, starting with a letter"),
  label: requiredText,
  scope: z.enum(SCOPES),
  audience: z.enum(AUDIENCES).optional(),
  required: z.boolean().optional(),
};

export const fieldSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.enum(["text", "textarea"]), maxLength: z.int().min(1).optional() }),
  z.object({ ...base, type: z.enum(["ra_number", "email", "phone", "number", "checkbox"]) }),
  z.object({
    ...base,
    type: z.enum(["single_choice", "multiple_choice"]),
    options: z
      .array(requiredText)
      .min(2, "Needs at least two options")
      .refine((options) => new Set(options).size === options.length, "Options must not repeat"),
  }),
]);

export type FormField = z.infer<typeof fieldSchema>;

export const PRESETS = {
  name: { key: "name", label: "Full name", type: "text", scope: "member" },
  ra: { key: "ra", label: "RA number", type: "ra_number", scope: "member", audience: "srm" },
  college: { key: "college", label: "College", type: "text", scope: "member", audience: "external" },
  email: { key: "email", label: "Email", type: "email", scope: "member" },
  phone: { key: "phone", label: "Phone", type: "phone", scope: "member" },
  year: { key: "year", label: "Year of study", type: "single_choice", options: ["1", "2", "3", "4", "5"], scope: "member", audience: "srm" },
  section: { key: "section", label: "Section", type: "text", scope: "member", audience: "srm" },
  department: { key: "department", label: "Department", type: "text", scope: "member", audience: "srm" },
  faName: { key: "fa_name", label: "Faculty advisor's name", type: "text", scope: "member", audience: "srm" },
  faEmail: { key: "fa_email", label: "Faculty advisor's email", type: "email", scope: "member", audience: "srm" },
} satisfies Record<string, FormField>;
