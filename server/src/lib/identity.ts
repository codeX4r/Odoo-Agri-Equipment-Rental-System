import { z } from "zod";

/** Accepts 90000 00206, +91 90000-00206 and similar. Returns 10 digits, or null. */
export function normalizePhone(input: string) {
  if (!/^[\d\s+()-]+$/.test(input)) return null;
  const digits = input.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export const phone = z.string().transform((value, ctx) => {
  const result = normalizePhone(value);
  if (result) return result;
  ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." });
  return z.NEVER;
});
/** Any script, including Hindi. PostgreSQL cannot store a null character, so control characters are refused. */
export const text = (max: number) => z.string().trim().min(1).max(max).regex(/^\P{Cc}*$/u, "Remove hidden characters.");
export const personName = text(100);
export const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
