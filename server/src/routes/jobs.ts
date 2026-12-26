import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type JobStatus, type User } from "../generated/prisma/client.js";
import { makeBill, takePayment } from "../lib/billing.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { quantity, pageQuery, paged, id as recordId, text } from "../lib/input.js";
import { billSummary } from "../lib/invoices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, OFFICE, bookingParts, bookingView, checkStatus, checkVersion, jobParts, jobView, lockJob, saveMeter, type JobRow } from "../lib/work.js";
import { payBody } from "./invoices.js";

/** Finishing work, the farmer's answer and settling disputes. */
export const jobsRouter = Router();

const jobStatus = z.enum(["running", "awaiting_approval", "disputed", "approved", "invoiced"]).transform((s) => s.toUpperCase() as JobStatus);

/** The office list, with the booking each job belongs to and its bill. */
const officeParts = { ...jobParts, booking: { include: bookingParts }, invoiceLines: { where: { active: true }, select: { invoiceId: true } }, fuelFills: { where: { cancelledAt: null }, select: { litres: true } } } satisfies Prisma.JobInclude;

jobsRouter.get("/", requireRole(...OFFICE), async (req, res) => {
  const { status, cursor, limit } = z.object({ status: jobStatus.optional(), ...pageQuery.shape }).parse(req.query);
  const [rows, counts] = await Promise.all([
    db.job.findMany({ where: { status }, include: officeParts, orderBy: { id: "desc" }, take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }) }),
    db.job.groupBy({ by: ["status"], _count: true }),
  ]);
  res.json({
    ...paged(rows, limit, (job) => ({
      id: job.id,
      booking: bookingView(job.booking),
      job: jobView(job),
      invoice_id: job.invoiceLines[0]?.invoiceId ?? null,
      litres: job.fuelFills.reduce((sum, f) => sum.plus(f.litres), new Prisma.Decimal(0)).toFixed(2),
    })),
    counts: Object.fromEntries(counts.map((c) => [c.status.toLowerCase(), c._count])),
  });
});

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
  if (meterEnd.minus(job.meterStart).plus(job.earlierHours).lt(idle)) {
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
  await saveMeter(tx, job.equipmentId, meterEnd);
  return {
    status: "AWAITING_APPROVAL", meterEnd, idleHours: body.idle_hours, idleReason: body.idle_reason,
    actualAcres: body.actual_acres, photoId: body.photo_id, note: body.note, finishedAt: new Date(), finishedById: user.id,
  };
}));

async function complete(tx: Prisma.TransactionClient, job: JobRow) {
  const { service } = await tx.booking.update({ where: { id: job.bookingId }, data: { status: "COMPLETED" } });
  // Every harvest is followed by a straw reaper offer.
  if (service === "HARVESTER") await tx.followUp.create({ data: { harvestId: job.bookingId } });
}

/** On the operator's phone, or from the farmer's own account. */
jobsRouter.post("/:id/approve", requireRole(...FIELD_WORK, "FARMER"), jobAction("approve", z.strictObject({ farmer_confirmed: z.literal(true) }), async (tx, job, _body, user) => {
  checkStatus(job, "AWAITING_APPROVAL");
  await complete(tx, job);
  return {
    status: "APPROVED", approvedAt: new Date(), approvedById: user.id, approvalBasis: "FARMER",
    farmerConfirmed: true, approvedIdleHours: job.idleHours,
  };
}));

jobsRouter.post("/:id/dispute", requireRole(...FIELD_WORK, "FARMER"), jobAction("dispute", z.strictObject({ reason: text }), async (_tx, job, body, user) => {
  checkStatus(job, "AWAITING_APPROVAL");
  return { status: "DISPUTED", disputedAt: new Date(), disputedById: user.id, disputeReason: body.reason };
}));

/** Lost time and acres are both argued about, so both can be corrected. */
const resolveBody = z.strictObject({ idle_hours: quantity(7), actual_acres: quantity(6).optional(), reason: text });

/** Replaces the farmer's confirmation, and is never recorded as one. */
const settle = (job: JobRow, body: z.output<typeof resolveBody>, user: User) => {
  checkIdle(body.idle_hours, job, job.meterEnd!); // always set once a job is finished
  if (job.booking.basis === "ACRE" && body.actual_acres && Number(body.actual_acres) === 0) {
    throw new ApiError(422, "ACRES_REQUIRED", "This work is billed by the acre. Enter the acres done.");
  }
  return {
    status: "APPROVED" as const, approvedAt: new Date(), approvedById: user.id, approvalBasis: "DISPUTE_RESOLUTION" as const, farmerConfirmed: false,
    approvedIdleHours: body.idle_hours, resolutionReason: body.reason, actualAcres: body.actual_acres,
  };
};
jobsRouter.post("/:id/resolve-dispute", requireRole(...OFFICE), jobAction("resolve-dispute", resolveBody, async (tx, job, body, user) => {
  checkStatus(job, "DISPUTED");
  const settled = settle(job, body, user);
  await complete(tx, job);
  return settled;
}));

/** Approved work with a wrong number, before it is billed. The farmer agreed to the old numbers, so it no longer counts as their consent. */
jobsRouter.post("/:id/correct", requireRole(...OFFICE), jobAction("correct", resolveBody, async (_tx, job, body, user) => {
  checkStatus(job, "APPROVED");
  return settle(job, body, user);
}));

/** Money taken in the field, right after the farmer agrees. Makes the bill for this job first when there is none. */
jobsRouter.post("/:id/collect", requireRole(...FIELD_WORK), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = payBody.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const job = await lockJob(tx, user, id); // an operator only reaches assigned work
    return once(tx, req, `jobs/${id}/collect`, body, 201, async () => {
      if (job.status !== "APPROVED" && job.status !== "INVOICED") throw new ApiError(409, "WRONG_STATUS", "The farmer has not agreed to this work yet.", { status: job.status.toLowerCase() });
      const line = await tx.invoiceLine.findFirst({ where: { jobId: id, active: true } });
      const invoiceId = line?.invoiceId ?? (await makeBill(tx, [id])).id;
      return billSummary(await takePayment(tx, invoiceId, body, user.id));
    });
  });
  res.status(reply.status).json(reply.body);
});
