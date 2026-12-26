import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { quantity, id as recordId, text } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, OFFICE, checkStatus, checkVersion, jobParts, jobView, lockJob, type JobRow } from "../lib/work.js";

/** Finishing work, the farmer's answer and settling disputes. */
export const jobsRouter = Router();

type Change<B> = (tx: Prisma.TransactionClient, job: JobRow, body: B, user: User) => Promise<Prisma.JobUncheckedUpdateInput>;

/** One change to a job: access, then retry, then version, then the change itself. */
const jobAction = <S extends z.ZodType>(name: string, schema: S, change: Change<z.output<S>>): RequestHandler =>
  async (req, res) => {
    const id = recordId.parse(req.params.id);
    const body = schema.parse(req.body);
    const { user } = currentAuth(req);
    const reply = await db.$transaction(async (tx) => {
      const job = await lockJob(tx, user, id);
      return once(tx, req, `jobs/${id}/${name}`, body, 200, async () => {
        checkVersion(req, job);
        const data = await change(tx, job, body, user);
        return jobView(await tx.job.update({ where: { id }, data: { ...data, version: { increment: 1 } }, include: jobParts }));
      });
    });
    res.status(reply.status).json(reply.body);
  };

function checkIdle(idle: string, job: JobRow, meterEnd: Prisma.Decimal) {
  if (meterEnd.minus(job.meterStart).lt(idle)) {
    throw new ApiError(422, "IDLE_TOO_LONG", "Time lost cannot be more than the hours on the meter.");
  }
}

const finishBody = z
  .strictObject({
    meter_end: quantity(7),
    idle_hours: quantity(7),
    idle_reason: text.optional(),
    actual_acres: quantity(6),
    photo_id: z.number().int().positive().max(2147483647),
    note: text.optional(),
  })
  .refine((b) => Number(b.idle_hours) === 0 || b.idle_reason, { path: ["idle_reason"], message: "Say why time was lost." });

jobsRouter.post("/:id/finish", requireRole(...FIELD_WORK), jobAction("finish", finishBody, async (tx, job, body, user) => {
  checkStatus(job, "RUNNING");
  const meterEnd = new Prisma.Decimal(body.meter_end);
  if (meterEnd.lt(job.meterStart)) {
    const start = job.meterStart.toFixed(2);
    throw new ApiError(422, "METER_TOO_LOW", `The start reading was ${start}.`, { last_reading: start });
  }
  checkIdle(body.idle_hours, job, meterEnd);
  if (job.booking.basis === "ACRE" && Number(body.actual_acres) === 0) {
    throw new ApiError(422, "ACRES_REQUIRED", "This work is billed by the acre. Enter the acres done.");
  }
  if (!job.photos.some((p) => p.id === body.photo_id)) {
    throw new ApiError(422, "PHOTO_NOT_FOUND", "Upload the photo of the finished field to this job first.");
  }
  await tx.equipment.update({ where: { id: job.equipmentId }, data: { meterHours: meterEnd } });
  return {
    status: "AWAITING_APPROVAL", meterEnd, idleHours: body.idle_hours, idleReason: body.idle_reason,
    actualAcres: body.actual_acres, photoId: body.photo_id, note: body.note, finishedAt: new Date(), finishedById: user.id,
  };
}));

const complete = (tx: Prisma.TransactionClient, job: JobRow) =>
  tx.booking.update({ where: { id: job.bookingId }, data: { status: "COMPLETED" } });

jobsRouter.post("/:id/approve", requireRole(...FIELD_WORK), jobAction("approve", z.strictObject({ farmer_confirmed: z.literal(true) }), async (tx, job, _body, user) => {
  checkStatus(job, "AWAITING_APPROVAL");
  await complete(tx, job);
  return {
    status: "APPROVED", approvedAt: new Date(), approvedById: user.id, approvalBasis: "FARMER",
    farmerConfirmed: true, approvedIdleHours: job.idleHours,
  };
}));

jobsRouter.post("/:id/dispute", requireRole(...FIELD_WORK), jobAction("dispute", z.strictObject({ reason: text }), async (_tx, job, body, user) => {
  checkStatus(job, "AWAITING_APPROVAL");
  return { status: "DISPUTED", disputedAt: new Date(), disputedById: user.id, disputeReason: body.reason };
}));

/** Replaces the farmer's confirmation, and is never recorded as one. */
jobsRouter.post("/:id/resolve-dispute", requireRole(...OFFICE), jobAction("resolve-dispute", z.strictObject({ idle_hours: quantity(7), reason: text }), async (tx, job, body, user) => {
  checkStatus(job, "DISPUTED");
  checkIdle(body.idle_hours, job, job.meterEnd!); // always set once a job is finished
  await complete(tx, job);
  return {
    status: "APPROVED", approvedAt: new Date(), approvedById: user.id, approvalBasis: "DISPUTE_RESOLUTION",
    approvedIdleHours: body.idle_hours, resolutionReason: body.reason,
  };
}));
