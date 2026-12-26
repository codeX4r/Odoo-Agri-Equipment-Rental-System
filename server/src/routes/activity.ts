import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { id as recordId, pageQuery, paged, text } from "../lib/input.js";
import { requireRole } from "../lib/session.js";

/** Who changed what, and why. There is no route that changes an entry. */
export const activityRouter = Router();
activityRouter.get("/", requireRole("OWNER"), async (req, res) => {
  const { user_id, search, cursor, limit } = z.object({ user_id: recordId.optional(), search: text.optional(), ...pageQuery.shape }).parse(req.query);
  const number = /^(?:[a-z]+-)?(\d{1,9})$/i.exec(search ?? "")?.[1];
  const rows = await db.activity.findMany({
    where: {
      userId: user_id,
      ...(search && {
        OR: [
          { detail: { contains: search, mode: "insensitive" } },
          { user: { name: { contains: search, mode: "insensitive" } } },
          ...(number ? [{ recordId: Number(number) }] : []),
        ],
      }),
    },
    include: { user: { select: { name: true, role: true } } },
    orderBy: { id: "desc" },
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  res.json(paged(rows, limit, (a) => ({
    id: a.id, action: a.action, record_id: a.recordId, detail: a.detail, user: a.user.name, role: a.user.role.toLowerCase(), at: a.createdAt.toISOString(),
  })));
});
