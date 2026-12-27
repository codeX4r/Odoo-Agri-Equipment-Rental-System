import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { FollowUpStatus, Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { id as recordId } from "../lib/input.js";
import { requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";

/** One row for each finished harvest, also before the farmer approves the work, until the farmer books a straw reaper or says no. */
export const followUpsRouter = Router();
followUpsRouter.use(requireRole(...OFFICE));

const parts = {
  harvest: { include: { field: { include: { farmer: true } }, job: { select: { actualAcres: true, finishedAt: true } } } },
  reaper: {
    select: {
      id: true, status: true, startAt: true,
      events: { where: { action: { in: ["queued", "scheduled"] }, user: { role: "FARMER" } }, select: { id: true }, take: 1 }, // the farmer booked it, not the office
    },
  },
} satisfies Prisma.FollowUpInclude;
const view = (f: Prisma.FollowUpGetPayload<{ include: typeof parts }>) => {
  const { farmer, ...field } = f.harvest.field;
  return {
    id: f.id,
    status: f.status.toLowerCase(),
    note: f.note,
    harvested_at: (f.harvest.job?.finishedAt ?? f.createdAt).toISOString(),
    acres: (f.harvest.job?.actualAcres ?? field.areaAcres).toFixed(2),
    farmer: { id: farmer.id, name: farmer.name, phone: farmer.phone, village: farmer.village },
    field_id: field.id,
    booking: f.reaper && { id: f.reaper.id, status: f.reaper.status.toLowerCase(), start_at: f.reaper.startAt?.toISOString() ?? null, by_farmer: f.reaper.events.length > 0 },
  };
};

followUpsRouter.get("/", async (_req, res) => {
  const [rows, waiting] = await Promise.all([
    db.followUp.findMany({ include: parts, orderBy: { id: "desc" }, take: 200 }),
    db.followUp.count({ where: { status: { in: ["OPEN", "CALLBACK"] } } }),
  ]);
  res.json({ items: rows.map(view), waiting });
});

const body = z.strictObject({ status: z.enum(["callback", "declined", "open"]).transform((s) => s.toUpperCase() as FollowUpStatus), note: text(500).optional() });
followUpsRouter.post("/:id/status", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const data = body.parse(req.body);
  const reply = await writeOnce(req, `follow-ups/${id}/status`, data, 200, async (tx) => {
    // The condition keeps a booking made at the same moment.
    const { count } = await tx.followUp.updateMany({ where: { id, status: { not: "BOOKED" } }, data });
    const row = await tx.followUp.findUnique({ where: { id }, include: parts });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Harvest not found.");
    if (!count) throw new ApiError(409, "WRONG_STATUS", "A straw reaper is already booked.");
    return view(row);
  });
  res.status(reply.status).json(reply.body);
});
