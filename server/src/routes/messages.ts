import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { env } from "../env.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { id as recordId, pageQuery, paged } from "../lib/input.js";
import { markSent, noticeParts, noticeView } from "../lib/outbox.js";
import { prepareReminders } from "../lib/reminders.js";
import { requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";

/** What farmers should be told. Staff share each message by hand and mark it here, or a connected service sends it. */
export const messagesRouter = Router();
messagesRouter.use(requireRole(...OFFICE));

messagesRouter.get("/", async (req, res) => {
  const { status, cursor, limit } = z.object({ status: z.enum(["waiting", "sent"]).default("waiting"), ...pageQuery.shape }).parse(req.query);
  const where = { sentAt: status === "sent" ? { not: null } : null };
  const [rows, waiting] = await Promise.all([
    db.notice.findMany({ where, include: noticeParts, orderBy: { id: status === "sent" ? "desc" : "asc" }, take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }) }),
    db.notice.count({ where: { sentAt: null } }),
  ]);
  const page = paged(rows, limit, (n) => n);
  res.json({
    items: await Promise.all(page.items.map(noticeView)),
    next_cursor: page.next_cursor,
    waiting,
    automatic: !!(env.MESSAGE_URL && env.MESSAGE_SECRET), // messages go out by themselves
  });
});

messagesRouter.post("/:id/sent", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const reply = await writeOnce(req, `messages/${id}/sent`, {}, 200, async (tx, userId) => {
    const { count, notice } = await markSent(tx, id, userId);
    if (!notice) throw new ApiError(404, "NOT_FOUND", "This message is out of date. Load the list again.");
    if (!count) throw new ApiError(409, "WRONG_STATUS", "This message is already shared.");
    return { id };
  });
  res.status(reply.status).json(reply.body);
});

/** Reminders are also prepared by a timer. The button does it now, and includes bills of this week. */
messagesRouter.post("/reminders", async (req, res) => {
  const reply = await writeOnce(req, "messages/reminders", {}, 201, async (tx) => ({ created: await prepareReminders(tx) }));
  res.status(reply.status).json(reply.body);
});
