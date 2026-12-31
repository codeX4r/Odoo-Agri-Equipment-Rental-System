import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { FuelFill, Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { once, writeOnce } from "../lib/idempotency.js";
import { checkSnapshot } from "../lib/offline.js";
import { quantity, pageQuery, paged, id as recordId, text } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, OFFICE, visibleTo } from "../lib/work.js";

/** Diesel put into machines. */
export const fuelRouter = Router();

const parts = { equipment: { select: { code: true } } } satisfies Prisma.FuelFillInclude;
const fuelView = (f: FuelFill & { equipment: { code: string } }) => ({
  id: f.id,
  equipment_id: f.equipmentId,
  equipment: f.equipment.code,
  job_id: f.jobId,
  litres: f.litres.toFixed(2),
  cost: f.cost.toFixed(2),
  filled_at: f.filledAt.toISOString(),
  filled_by: f.filledById,
});

const listQuery = z.object({ equipment_id: recordId.optional(), job_id: recordId.optional(), ...pageQuery.shape });

fuelRouter.get("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { user } = currentAuth(req);
  const { equipment_id, job_id, cursor, limit } = listQuery.parse(req.query);
  const rows = await db.fuelFill.findMany({
    where: { cancelledAt: null, equipmentId: equipment_id, jobId: job_id, ...(user.role === "OPERATOR" && { filledById: user.id }) },
    include: parts,
    orderBy: { id: "desc" },
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  res.json(paged(rows, limit, fuelView));
});

const id = z.number().int().positive().max(2147483647);
const aboveZero = (digits: number) => quantity(digits).refine((v) => Number(v) > 0, "Enter more than 0.");
const fuelBody = z
  .strictObject({
    job_id: id.optional(),
    equipment_id: id.optional(),
    litres: aboveZero(5),
    cost: aboveZero(8),
    filled_at: z.iso.datetime({ offset: true }).optional(), // set by a phone that was offline
  })
  .refine((b) => (b.job_id === undefined) !== (b.equipment_id === undefined), "Send either job_id or equipment_id.");

fuelRouter.post("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { user } = currentAuth(req);
  const body = fuelBody.parse(req.body);
  const reply = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`; // copies of this request wait for each other
    let equipmentId: number;
    let jobBookingId: number | undefined;
    if (body.job_id) {
      const job = await tx.job.findFirst({ where: { id: body.job_id, booking: visibleTo(user) } });
      if (!job) throw new ApiError(404, "NOT_FOUND", "Job not found.");
      equipmentId = job.equipmentId;
      jobBookingId = job.bookingId;
    } else {
      const machine = await tx.equipment.findFirst({
        where: {
          id: body.equipment_id,
          meterHours: { not: null }, // machines with an engine
          // Operators can only fill machines they are booked to use.
          ...(user.role === "OPERATOR" && {
            resource: { slots: { some: { active: true, booking: { status: { in: ["SCHEDULED", "IN_PROGRESS"] }, ...visibleTo(user) } } } },
          }),
        },
      });
      if (!machine) throw new ApiError(404, "NOT_FOUND", "Machine not found.");
      equipmentId = machine.id;
    }
    return once(tx, req, "fuel", body, 201, async () => {
      if (req.get("X-Work-Snapshot") !== undefined) {
        const bookingId = jobBookingId ?? recordId.parse(req.get("X-Booking-Id"));
        await checkSnapshot(tx, req, bookingId, equipmentId);
      }
      const filledAt = body.filled_at ? new Date(body.filled_at) : new Date();
      if (filledAt.getTime() > Date.now() + 5 * 60 * 1000) { // phone clocks can be a little ahead
        throw new ApiError(422, "FUTURE_TIME", "The fill time cannot be in the future.");
      }
      return fuelView(await tx.fuelFill.create({
        data: { equipmentId, jobId: body.job_id, litres: body.litres, cost: body.cost, filledAt, filledById: user.id },
        include: parts,
      }));
    });
  });
  res.status(reply.status).json(reply.body);
});

/** A fill typed in by mistake. It stays in the records with the reason and leaves every total. */
fuelRouter.post("/:id/cancel", requireRole(...OFFICE), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ reason: text }).parse(req.body);
  const reply = await writeOnce(req, `fuel/${id}/cancel`, body, 200, async (tx) => {
    const { count } = await tx.fuelFill.updateMany({ where: { id, cancelledAt: null }, data: { cancelledAt: new Date(), cancelReason: body.reason } });
    if (!count) throw new ApiError(404, "NOT_FOUND", "Diesel fill not found.");
    return { id };
  });
  res.status(reply.status).json(reply.body);
});
