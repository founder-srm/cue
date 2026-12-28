import { z } from "zod";

export function normalizeRa(input: string): string | undefined {
  const ra = input.trim().toUpperCase();
  return /^RA\d{13}$/.test(ra) ? ra : undefined;
}

export function normalizePhone(input: string): string | undefined {
  return /^(?:\+91|0)?([6-9]\d{9})$/.exec(input.replace(/\s/g, ""))?.[1];
}

export function normalizeEmail(input: string): string | undefined {
  return z.string().trim().toLowerCase().pipe(z.email()).safeParse(input).data;
}

export function enrollmentYear(ra: string): number {
  return 2000 + Number(ra.slice(2, 4));
}

/** A schema that accepts whatever a normalize function accepts, and returns the cleaned value. */
export function cleaned(normalize: (input: string) => string | undefined, message: string) {
  return z.string().transform((value, ctx) => {
    const clean = normalize(value);
    if (clean !== undefined) return clean;
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  });
}
