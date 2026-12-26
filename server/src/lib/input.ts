import { z } from "zod";

export const recordId = z.coerce.number().int().positive().max(2147483647);
export const page = { cursor: recordId.optional(), limit: z.coerce.number().int().min(1).max(100).default(25) };
export const day = z.iso.date();
/** Free text in any script. PostgreSQL cannot store a null character. */
export const text = z.string().trim().min(1).max(500).regex(/^[^\0]*$/, "Remove hidden characters.");
/** Quantities travel as strings, so no digits are lost to floating point. */
export const decimal = (wholeDigits: number) =>
  z.string().regex(new RegExp(`^\\d{1,${wholeDigits}}(\\.\\d{1,2})?$`), "Enter a number with at most 2 decimals, as text.");

/** Fetch one row more than `limit`, so the extra row tells whether another page exists. */
export function pageOf<T extends { id: number }, V>(rows: T[], limit: number, view: (row: T) => V) {
  return { items: rows.slice(0, limit).map(view), next_cursor: rows.length > limit ? rows[limit - 1]!.id : null };
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** The moment a calendar day starts in India. */
export const dayStart = (date: string) => new Date(`${date}T00:00:00+05:30`);
export const dayEnd = (date: string) => new Date(dayStart(date).getTime() + DAY_MS);
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** For DATE columns, which Prisma reads and writes as midnight UTC. */
export const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const fromDate = (date: Date) => date.toISOString().slice(0, 10);
