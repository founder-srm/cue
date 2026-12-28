import { DEFAULT_MAX_LENGTH, err, ok, type EventConfig, type FormField, type Issue, type Result } from "@cue/config";

export type ChangeOptions = { registrationOpened: boolean; override: boolean };

function sameField(a: FormField, b: FormField): boolean {
  const essence = (field: FormField) =>
    JSON.stringify([
      field.key, field.label, field.type, field.scope, field.audience ?? null, field.required !== false,
      "options" in field ? field.options : null,
      field.type === "text" || field.type === "textarea" ? field.maxLength ?? DEFAULT_MAX_LENGTH[field.type] : null,
    ]);
  return essence(a) === essence(b);
}

function teamSize({ participation }: EventConfig): string {
  return participation.type === "solo" ? "" : `${participation.min}-${participation.max}`;
}

/** Paths of the risky edits between two configs. */
export function riskyChanges(before: EventConfig, after: EventConfig): string[] {
  const paths: string[] = [];
  if (before.participation.type !== after.participation.type || teamSize(before) !== teamSize(after)) {
    paths.push("participation");
  }
  if (before.pricing.type !== after.pricing.type) paths.push("pricing.type");
  if ([...before.audience].sort().join() !== [...after.audience].sort().join()) paths.push("audience");
  for (const field of before.fields) {
    const next = after.fields.find((candidate) => candidate.key === field.key);
    if (!next || !sameField(field, next)) paths.push(`fields.${field.key}`);
  }
  return paths;
}

export function checkConfigChange(
  before: EventConfig,
  after: EventConfig,
  { registrationOpened, override }: ChangeOptions,
): Result<{ overridden: string[] }, Issue[]> {
  const issues: Issue[] = [];
  for (const key of ["eventId", "slug"] as const) {
    if (before[key] !== after[key]) issues.push({ path: key, code: "locked", message: "Cannot change after opening in Cue" });
  }
  const risky = registrationOpened ? riskyChanges(before, after) : [];
  if (!override) {
    for (const path of risky) {
      issues.push({ path, code: "needs_override", message: "Registration has opened, so this needs an override" });
    }
  }
  return issues.length > 0 ? err(issues) : ok({ overridden: risky });
}
