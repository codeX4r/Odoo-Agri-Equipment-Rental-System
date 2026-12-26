import type { Prisma } from "../generated/prisma/client.js";
import { toDate, today } from "./input.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** A reminder for every unpaid bill, except those reminded this week or promised for a later day. */
export async function prepareReminders(tx: Prisma.TransactionClient, automatic = false) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(4001)`; // the button and the timer never prepare the same one twice
  const unpaid = await tx.invoice.findMany({
    where: {
      paid: { lt: tx.invoice.fields.total }, cancelledAt: null, notices: { none: { sentAt: null } },
      ...(automatic && { createdAt: { lt: new Date(Date.now() - WEEK_MS) } }), // a new bill gets a week first
      AND: [
        { OR: [{ remindedAt: null }, { remindedAt: { lt: new Date(Date.now() - WEEK_MS) } }] },
        { OR: [{ promisedOn: null }, { promisedOn: { lte: toDate(today()) } }] },
      ],
    },
    select: { id: true, farmerId: true },
    orderBy: { id: "asc" },
  });
  await tx.notice.createMany({ data: unpaid.map((i) => ({ kind: "REMINDER" as const, invoiceId: i.id, farmerId: i.farmerId })) });
  return unpaid.length;
}
