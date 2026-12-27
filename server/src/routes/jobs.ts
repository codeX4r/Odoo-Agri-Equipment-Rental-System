import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type JobStatus, type PauseReason, type User } from "../generated/prisma/client.js";
import { makeBill, takePayment } from "../lib/billing.js";
import { continueBooking, logBooking } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { followHarvest } from "../lib/follow-ups.js";
import { isHire } from "../lib/hire.js";
import { once } from "../lib/idempotency.js";
import { quantity, pageQuery, paged, id as recordId, text } from "../lib/input.js";
import { endPause, isBroken } from "../lib/pauses.js";
import { billSummary, money } from "../lib/invoices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, OFFICE, bookingParts, bookingView, checkHours, checkStatus, checkVersion, jobParts, jobView, lockJob, releaseBooking, saveMeter, setMeter, type JobRow } from "../lib/work.js";
import { payBody } from "./invoices.js";

/** Finishing work, the farmer's answer and settling disputes. */
export const jobsRouter = Router();

const jobStatus = z.enum(["running", "awaiting_approval", "disputed", "approved", "invoiced", "stopped"]).transform((s) => s.toUpperCase() as JobStatus);

/** The office list, with the booking each job belongs to and its bill. */
const officeParts = { ...jobParts, booking: { include: bookingParts }, invoiceLines: { where: { active: true }, select: { invoiceId: true, invoice: { select: { total: true, paid: true } } } }, fuelFills: { where: { cancelledAt: null }, select: { litres: true } } } satisfies Prisma.JobInclude;

jobsRouter.get("/", requireRole(...OFFICE), async (req, res) => {
  const { status, cursor, limit } = z.object({ status: jobStatus.optional(), ...pageQuery.shape }).parse(req.query);
  const [rows, counts] = await Promise.all([
    db.job.findMany({ where: { status }, include: officeParts, orderBy: { id: "desc" }, take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }) }),
    db.job.groupBy({ by: ["status"], _count: true }),
  ]);
  res.json({
    ...paged(rows, limit, (job) => {
      const bill = job.invoiceLines[0];
      return {
        id: job.id,
        booking: bookingView(job.booking),
        job: jobView(job),
        invoice_id: bill?.invoiceId ?? null,
        invoice_total: bill ? money(bill.invoice.total) : null,
        invoice_balance: bill ? money(bill.invoice.total.minus(bill.invoice.paid)) : null,
        litres: job.fuelFills.reduce((sum, f) => sum.plus(f.litres), new Prisma.Decimal(0)).toFixed(2),
      };
    }),
    counts: Object.fromEntries(counts.map((c) => [c.status.toLowerCase(), c._count])),
  });
});

type Change<B> = (tx: Prisma.TransactionClient, job: JobRow, body: B, user: User) => Promise<Prisma.JobUncheckedUpdateInput>;

/** One change to a job: access, then retry, then version, then the change itself. Work that ends up approved without an account is billed at once. */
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
        const saved = await tx.job.update({ where: { id }, data: { ...data, version: { increment: 1 } }, include: jobParts });
        if (data.approvalBasis !== "NO_ACCOUNT") return jobView(saved);
        await complete(tx, job);
        const invoice = await makeBill(tx, [id]);
        return { ...jobView(await tx.job.findUniqueOrThrow({ where: { id }, include: jobParts })), invoice_id: invoice.id };
      });
    });
    res.status(reply.status).json(reply.body);
  };

/** Nobody can approve in the farmer portal without an account, so the work counts as recorded. Never stored as the farmer's consent. */
const hasAccount = (job: JobRow) => job.booking.field.farmer.userId !== null;
const withoutAccount = (idleHours: Prisma.Decimal | string, user: User) =>
  ({ status: "APPROVED", approvalBasis: "NO_ACCOUNT", farmerConfirmed: false, approvedIdleHours: idleHours, approvedAt: new Date(), approvedById: user.id }) as const;

function checkIdle(idle: string, job: JobRow, meterEnd: Prisma.Decimal) {
  if (meterEnd.minus(job.meterStart).plus(job.earlierHours).lt(idle)) {
    throw new ApiError(422, "IDLE_TOO_LONG", "Time lost cannot be more than the hours on the meter.");
  }
}

/** Fields are rarely measured exactly, but a tenth more than saved is worth a second look. */
const MORE_THAN_FIELD = 1.1;
const finishBody = z
  .strictObject({
    meter_end: quantity(7),
    idle_hours: quantity(7),
    idle_reason: text.optional(),
    actual_acres: quantity(6),
    photo_id: z.number().int().positive().max(2147483647),
    note: text.optional(),
    rest_later: z.boolean().default(false), // a part of the field is left, and goes back to the queue
    checked: z.boolean().default(false), // the operator looked again at an unusual number
  })
  .refine((b) => Number(b.idle_hours) === 0 || b.idle_reason, { path: ["idle_reason"], message: "Say why time was lost." });

jobsRouter.post("/:id/finish", requireRole(...FIELD_WORK), jobAction("finish", finishBody, async (tx, job, body, user) => {
  checkStatus(job, "RUNNING");
  const meterEnd = new Prisma.Decimal(body.meter_end);
  if (meterEnd.lt(job.meterStart)) {
    const start = job.meterStart.toFixed(2);
    throw new ApiError(422, "METER_TOO_LOW", `The start reading was ${start}.`, { last_reading: start });
  }
  checkHours(job, meterEnd);
  checkIdle(body.idle_hours, job, meterEnd);
  if (job.booking.basis === "ACRE" && Number(body.actual_acres) === 0) {
    throw new ApiError(422, "ACRES_REQUIRED", "This work is billed by the acre. Enter the acres done.");
  }
  if (!job.photos.some((p) => p.id === body.photo_id)) {
    throw new ApiError(422, "PHOTO_NOT_FOUND", "Upload the photo of the finished field to this job first.");
  }
  const booking = await tx.booking.findUniqueOrThrow({ where: { id: job.bookingId }, include: bookingParts });
  const area = booking.acres ?? booking.field.areaAcres;
  const hire = isHire(booking.basis); // paid for the time, whatever was done in it
  if (!hire && !body.checked && area.times(MORE_THAN_FIELD).lt(body.actual_acres)) {
    throw new ApiError(422, "TOO_MANY_ACRES", `The field is ${area.toFixed(2)} acres. Check the acres again.`, { field_acres: area.toFixed(2) });
  }
  if (body.rest_later) {
    if (hire) throw new ApiError(422, "NOTHING_LEFT", "A hire by the week or month has no rest to do later.");
    const rest = area.minus(body.actual_acres);
    if (rest.lte(0)) throw new ApiError(422, "NOTHING_LEFT", `All ${area.toFixed(2)} acres are done, so nothing is left for later.`);
    await continueBooking(tx, user.id, booking, body.note ?? `${rest.toFixed(2)} acres are left`, rest);
  }
  await endPause(tx, job, user.id);
  await saveMeter(tx, job.equipmentId, meterEnd);
  await releaseBooking(tx, booking, job.startedAt);
  await followHarvest(tx, booking); // the stubble can burn before the farmer approves the work
  return {
    status: "AWAITING_APPROVAL", meterEnd, idleHours: body.idle_hours, idleReason: body.idle_reason,
    actualAcres: body.actual_acres, photoId: body.photo_id, note: body.note, finishedAt: new Date(), finishedById: user.id,
    ...(!hasAccount(job) && withoutAccount(body.idle_hours, user)),
  };
}));

const pauseBody = z
  .strictObject({ reason: z.enum(["rain", "wet_field", "fuel", "waiting", "other"]), note: text.optional() })
  .refine((b) => b.reason !== "other" || b.note, { path: ["note"], message: "Say what happened." });
/** Rain for an hour or two. The operator pauses and goes on alone, and nobody has to allow it. */
jobsRouter.post("/:id/pause", requireRole(...FIELD_WORK), jobAction("pause", pauseBody, async (tx, job, body, user) => {
  checkStatus(job, "RUNNING");
  if (job.pauses.some((p) => !p.endedAt)) throw new ApiError(409, "ALREADY_PAUSED", "This work is already paused.");
  await tx.jobPause.create({ data: { jobId: job.id, reason: body.reason.toUpperCase() as PauseReason, note: body.note, startedById: user.id } });
  return {};
}));

const resumeBody = z.strictObject({ hours: quantity(4).refine((v) => Number(v) > 0, "Enter the hours lost.") });
jobsRouter.post("/:id/resume", requireRole(...FIELD_WORK), jobAction("resume", resumeBody, async (tx, job, body, user) => {
  checkStatus(job, "RUNNING");
  const { code } = await tx.equipment.findUniqueOrThrow({ where: { id: job.equipmentId }, select: { code: true } });
  if (await isBroken(tx, code)) throw new ApiError(409, "MACHINE_BROKEN", `${code} is not repaired yet. The manager can also send another machine.`);
  if (!(await endPause(tx, job, user.id, body.hours))) throw new ApiError(409, "NOT_PAUSED", "This work is not paused.");
  return {};
}));

const stopBody = z.strictObject({ meter_end: quantity(7), reason: text });
/** Rain or a breakdown before anything was done. The farmer pays nothing and keeps the place in the queue, and the machine is free. */
jobsRouter.post("/:id/stop", requireRole(...FIELD_WORK), jobAction("stop", stopBody, async (tx, job, body, user) => {
  checkStatus(job, "RUNNING");
  const meterEnd = new Prisma.Decimal(body.meter_end);
  if (meterEnd.lt(job.meterStart)) throw new ApiError(422, "METER_TOO_LOW", `The start reading was ${job.meterStart.toFixed(2)}.`, { last_reading: job.meterStart.toFixed(2) });
  checkHours(job, meterEnd);
  const hours = meterEnd.minus(job.meterStart).plus(job.earlierHours);
  const booking = await tx.booking.findUniqueOrThrow({ where: { id: job.bookingId }, include: bookingParts });
  await endPause(tx, job, user.id);
  await saveMeter(tx, job.equipmentId, meterEnd);
  await releaseBooking(tx, booking, job.startedAt);
  await tx.booking.update({ where: { id: booking.id }, data: { status: "CANCELLED" } });
  await logBooking(tx, booking.id, user.id, "stopped", body.reason);
  const next = await continueBooking(tx, user.id, booking, body.reason, booking.acres);
  await tx.followUp.updateMany({ where: { reaperId: booking.id }, data: { reaperId: next.id } });
  return {
    status: "STOPPED", meterEnd, idleHours: hours, approvedIdleHours: hours, idleReason: body.reason, actualAcres: 0, finishedAt: new Date(), finishedById: user.id,
  };
}));

const meterBody = z.strictObject({ meter_start: quantity(7), meter_end: quantity(7).optional(), reason: text });
/** A reading typed in wrong. Pay, hours and the machine follow, so it is only possible before the operator is paid. */
jobsRouter.post("/:id/correct-meter", requireRole(...OFFICE), jobAction("correct-meter", meterBody, async (tx, job, body, user) => {
  if (job.payoutId) throw new ApiError(409, "ALREADY_PAID_OUT", "The operator is already paid for these hours.");
  const hourly = job.booking.basis === "HOUR";
  if (job.status === "INVOICED" && hourly) throw new ApiError(409, "WRONG_STATUS", "This work is billed by the hour. Cancel the bill first.", { status: "invoiced" });
  const [start, end] = [new Prisma.Decimal(body.meter_start), body.meter_end === undefined ? null : new Prisma.Decimal(body.meter_end)];
  if ((end === null) !== (job.meterEnd === null)) throw new ApiError(422, "INVALID_INPUT", job.meterEnd ? "Send the end reading too." : "This work is still running, so it has no end reading.");
  if (end && end.lt(start)) throw new ApiError(422, "METER_TOO_LOW", `The end cannot be below the start of ${start.toFixed(2)}.`, { last_reading: start.toFixed(2) });
  const before = await tx.job.aggregate({ where: { equipmentId: job.equipmentId, id: { not: job.id }, startedAt: { lt: job.startedAt } }, _max: { meterEnd: true } });
  if (before._max.meterEnd?.gt(start)) throw new ApiError(422, "METER_TOO_LOW", `The job before this one ended at ${before._max.meterEnd.toFixed(2)}.`, { last_reading: before._max.meterEnd.toFixed(2) });
  if (end) {
    checkHours({ startedAt: job.startedAt, meterStart: start }, end);
    if (job.status !== "STOPPED") checkIdle((job.approvedIdleHours ?? job.idleHours!).toFixed(2), { ...job, meterStart: start }, end);
    if (job.status !== "STOPPED") checkIdle(job.idleHours!.toFixed(2), { ...job, meterStart: start }, end);
  }
  // A later reading of the machine is newer than this job and stays.
  const machine = await tx.equipment.findUniqueOrThrow({ where: { id: job.equipmentId } });
  if (machine.meterHours?.equals(job.meterEnd ?? job.meterStart)) await setMeter(tx, machine.id, end ?? start);
  const agreed = job.status === "APPROVED" && hourly; // the farmer said yes to other hours
  return {
    meterStart: start, meterEnd: end, ...(job.status === "STOPPED" && { idleHours: end!.minus(start).plus(job.earlierHours), approvedIdleHours: end!.minus(start).plus(job.earlierHours) }),
    ...(agreed && { approvalBasis: "DISPUTE_RESOLUTION" as const, farmerConfirmed: false, resolutionReason: body.reason, approvedAt: new Date(), approvedById: user.id }),
  };
}));

async function complete(tx: Prisma.TransactionClient, job: JobRow) {
  const booking = await tx.booking.update({ where: { id: job.bookingId }, data: { status: "COMPLETED" } });
  await followHarvest(tx, booking); // for harvests finished before this was done at the finish
}

const approveBody = z.strictObject({ farmer_confirmed: z.literal(true) });
/** Only the farmer, from the farmer panel, can approve finished work. Approving marks the booking completed and creates its bill right away. */
jobsRouter.post("/:id/approve", requireRole("FARMER"), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = approveBody.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const job = await lockJob(tx, user, id);
    return once(tx, req, `jobs/${id}/approve`, body, 200, async () => {
      checkVersion(req, job);
      checkStatus(job, "AWAITING_APPROVAL");
      await tx.job.update({
        where: { id },
        data: {
          status: "APPROVED", approvedAt: new Date(), approvedById: user.id, approvalBasis: "FARMER",
          farmerConfirmed: true, approvedIdleHours: job.idleHours, version: { increment: 1 },
        },
      });
      await complete(tx, job);
      const invoice = await makeBill(tx, [id]);
      const updated = await tx.job.findUniqueOrThrow({ where: { id }, include: jobParts });
      return { ...jobView(updated), invoice_id: invoice.id };
    });
  });
  res.status(reply.status).json(reply.body);
});

/** Work that was already waiting when the farmer turned out to have no account. New work is billed at the finish. */
jobsRouter.post("/:id/bill", requireRole(...OFFICE), jobAction("bill", z.strictObject({}), async (_tx, job, _body, user) => {
  checkStatus(job, "AWAITING_APPROVAL");
  if (hasAccount(job)) throw new ApiError(409, "HAS_ACCOUNT", "This farmer has an account and approves the work there.");
  return withoutAccount(job.idleHours!, user);
}));

jobsRouter.post("/:id/dispute", requireRole("FARMER"), jobAction("dispute", z.strictObject({ reason: text }), async (_tx, job, body, user) => {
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

/** Money for approved work. Operators note only the cash a farmer hands them, for their own jobs. The rest is for the office. */
jobsRouter.post("/:id/collect", requireRole(...FIELD_WORK), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = payBody.parse(req.body);
  const { user } = currentAuth(req);
  if (user.role === "OPERATOR" && body.method !== "CASH") throw new ApiError(403, "NOT_ALLOWED", "Operators only record cash.");
  const reply = await db.$transaction(async (tx) => {
    const job = await lockJob(tx, user, id);
    return once(tx, req, `jobs/${id}/collect`, body, 201, async () => {
      if (job.status !== "APPROVED" && job.status !== "INVOICED") throw new ApiError(409, "WRONG_STATUS", "The farmer has not agreed to this work yet.", { status: job.status.toLowerCase() });
      const line = await tx.invoiceLine.findFirst({ where: { jobId: id, active: true } });
      const invoiceId = line?.invoiceId ?? (await makeBill(tx, [id])).id;
      return billSummary(await takePayment(tx, invoiceId, body, user.id));
    });
  });
  res.status(reply.status).json(reply.body);
});
