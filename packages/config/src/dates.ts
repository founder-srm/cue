import { z } from "zod";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function isIsoDate(value: unknown): value is string {
  return z.iso.date().safeParse(value).success;
}

export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

export function istDate(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
