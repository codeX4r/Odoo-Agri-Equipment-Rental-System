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
