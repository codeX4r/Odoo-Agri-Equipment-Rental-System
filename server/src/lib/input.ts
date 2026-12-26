import { z } from "zod";

export const id = z.coerce.number().int().positive().max(2147483647);
export const pageQuery = z.object({ cursor: id.optional(), limit: z.coerce.number().int().min(1).max(100).default(25) });

/** Reads one extra row to learn whether another page follows. */
export const page = ({ cursor, limit }: z.infer<typeof pageQuery>) =>
  ({ orderBy: { id: "asc" }, take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }) }) as const;
export const paged = <T extends { id: number }, R>(rows: T[], limit: number, show: (row: T) => R) => ({
  items: rows.slice(0, limit).map(show),
  next_cursor: rows.length > limit ? rows[limit - 1]!.id : null,
});

/** A positive decimal as text or number, for example "4.8". Kept as text so no digits are lost. */
export const decimal = (wholeDigits: number, places: number) =>
  z
    .union([z.string(), z.number()])
    .transform(String)
    .pipe(
      z
        .string()
        .trim()
        .regex(new RegExp(`^\\d{1,${wholeDigits}}(\\.\\d{1,${places}})?$`), `Use a number with up to ${places} decimals.`)
        .refine((v) => Number(v) > 0, "Must be more than 0."),
    );

/** A quantity as text, zero allowed, for example "0" or "3107.8". */
export const quantity = (wholeDigits: number) =>
  z.string().regex(new RegExp(`^\\d{1,${wholeDigits}}(\\.\\d{1,2})?$`), "Enter a number with at most 2 decimals, as text.");
/** Free text in any script. PostgreSQL cannot store a null character. */
export const text = z.string().trim().min(1).max(500).regex(/^[^\0]*$/, "Remove hidden characters.");

export const day = z.iso.date();
const DAY_MS = 24 * 60 * 60 * 1000;
/** The moment a calendar day starts in India. */
export const dayStart = (date: string) => new Date(`${date}T00:00:00+05:30`);
export const dayEnd = (date: string) => new Date(dayStart(date).getTime() + DAY_MS);
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** The day a moment falls on in India. */
export const localDay = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** For DATE columns, which Prisma reads and writes as midnight UTC. */
export const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const fromDate = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (date: string, count: number) => fromDate(new Date(toDate(date).getTime() + count * DAY_MS));
