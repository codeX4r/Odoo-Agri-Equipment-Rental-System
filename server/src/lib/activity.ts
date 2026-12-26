import type { Prisma } from "../generated/prisma/client.js";

/** One line in the owner's log, in the same transaction as the change. Never pass a password here. */
export const logActivity = (tx: Prisma.TransactionClient, userId: number, action: string, recordId?: number | null, detail?: string) =>
  tx.activity.create({ data: { userId, action, recordId, detail: detail?.slice(0, 500) } });

/** The parts of a request worth reading later. Everything else stays out of the log. */
export function detailOf(input: unknown) {
  const { reason, issue, condition, early_reason, note, amount, hours, booking_ids } = (input ?? {}) as Record<string, unknown>;
  const words = [reason, issue, condition, early_reason, note].filter((v): v is string => typeof v === "string");
  if (amount !== undefined) words.unshift(`₹${String(amount)}`);
  if (typeof hours === "string") words.unshift(`${hours} h`);
  if (Array.isArray(booking_ids)) words.unshift(booking_ids.map((id) => `BK-${id}`).join(", "));
  return words.join(". ") || undefined;
}
