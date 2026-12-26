import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { queuePlace } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { id as recordId, pageQuery, paged, toDate, today } from "../lib/input.js";
import { invoiceParts, invoiceView } from "../lib/invoices.js";
import { requireRole } from "../lib/session.js";
import { OFFICE, bookingParts, bookingView } from "../lib/work.js";

/** What farmers should be told. Staff share each message by hand and mark it here. */
export const messagesRouter = Router();
messagesRouter.use(requireRole(...OFFICE));

const parts = {
  farmer: { select: { id: true, name: true, phone: true } },
  booking: { include: bookingParts },
  invoice: { include: invoiceParts },
  sentBy: { select: { name: true } },
} satisfies Prisma.NoticeInclude;

messagesRouter.get("/", async (req, res) => {
  const { status, cursor, limit } = z.object({ status: z.enum(["waiting", "sent"]).default("waiting"), ...pageQuery.shape }).parse(req.query);
  const where = { sentAt: status === "sent" ? { not: null } : null };
  const [rows, waiting] = await Promise.all([
    db.notice.findMany({ where, include: parts, orderBy: { id: status === "sent" ? "desc" : "asc" }, take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }) }),
    db.notice.count({ where: { sentAt: null } }),
  ]);
  const page = paged(rows, limit, (n) => n);
  res.json({
    items: await Promise.all(page.items.map(async (n) => ({
      id: n.id,
      kind: n.kind.toLowerCase(),
      farmer: n.farmer,
      booking: n.booking && bookingView(n.booking),
      queue_place: n.booking && (await queuePlace(db, n.booking)),
      invoice: n.invoice && invoiceView(n.invoice),
      was_at: n.wasAt?.toISOString() ?? null,
      created_at: n.createdAt.toISOString(),
      sent_at: n.sentAt?.toISOString() ?? null,
      sent_by: n.sentBy?.name ?? null,
    }))),
    next_cursor: page.next_cursor,
    waiting,
  });
});

messagesRouter.post("/:id/sent", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const reply = await writeOnce(req, `messages/${id}/sent`, {}, 200, async (tx, userId) => {
    const { count } = await tx.notice.updateMany({ where: { id, sentAt: null }, data: { sentAt: new Date(), sentById: userId } });
    const notice = await tx.notice.findUnique({ where: { id } });
    if (!notice) throw new ApiError(404, "NOT_FOUND", "This message is out of date. Load the list again.");
    if (!count) throw new ApiError(409, "WRONG_STATUS", "This message is already shared.");
    if (notice.kind === "REMINDER") await tx.invoice.update({ where: { id: notice.invoiceId! }, data: { remindedAt: new Date() } });
    return { id };
  });
  res.status(reply.status).json(reply.body);
});

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** A reminder for every unpaid bill, except those reminded this week or promised for a later day. */
messagesRouter.post("/reminders", async (req, res) => {
  const reply = await writeOnce(req, "messages/reminders", {}, 201, async (tx) => {
    const unpaid = await tx.invoice.findMany({
      where: {
        paid: { lt: tx.invoice.fields.total }, cancelledAt: null, notices: { none: { sentAt: null } },
        AND: [
          { OR: [{ remindedAt: null }, { remindedAt: { lt: new Date(Date.now() - WEEK_MS) } }] },
          { OR: [{ promisedOn: null }, { promisedOn: { lte: toDate(today()) } }] },
        ],
      },
      select: { id: true, farmerId: true },
      orderBy: { id: "asc" },
    });
    await tx.notice.createMany({ data: unpaid.map((i) => ({ kind: "REMINDER" as const, invoiceId: i.id, farmerId: i.farmerId })) });
    return { created: unpaid.length };
  });
  res.status(reply.status).json(reply.body);
});
