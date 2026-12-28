import { enrollmentYear, istDate } from "@cue/config";

export function defaultYearOfStudy(ra: string, now: Date): string | undefined {
  const today = istDate(now);
  const movedUp = today.slice(5) >= "08-01" ? 1 : 0;
  const year = Number(today.slice(0, 4)) - enrollmentYear(ra) + movedUp;
  return year >= 1 && year <= 5 ? String(year) : undefined;
}
