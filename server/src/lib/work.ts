import type { Request } from "express";
import { Prisma, type Basis, type Job, type ResourceKind, type Service, type User } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";
import { buffersFor, holdsAfter, isHire } from "./hire.js";
import { fromDate, localDay } from "./input.js";

export const OFFICE = ["OWNER", "MANAGER"] as const;
export const FIELD_WORK = [...OFFICE, "OPERATOR"] as const;

/** Operators only reach bookings they are assigned to right now, and farmers only their own. Add this to every booking query. */
export const visibleTo = (user: User): Prisma.BookingWhereInput =>
  user.role === "OPERATOR" ? { slots: { some: { active: true, resource: { operatorId: user.id } } } }
  : user.role === "FARMER" ? { field: { farmer: { userId: user.id } } }
  : {};

export const bookingParts = {
  field: { include: { farmer: true } },
  group: { select: { id: true, name: true } },
  slots: {
    where: { active: true },
    orderBy: { resourceId: "asc" },
    include: { resource: { include: { equipment: true, operator: { select: { name: true } } } } },
  },
} satisfies Prisma.BookingInclude;
export const jobParts = {
  booking: { select: { basis: true, rate: true, units: true, field: { select: { farmer: { select: { userId: true } } } } } },
  photos: { select: { id: true, filename: true, contentType: true, uploadedAt: true }, orderBy: { id: "asc" } }, // never the image itself
  pauses: { orderBy: { id: "asc" } },
} satisfies Prisma.JobInclude;

export type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingParts }>;
export type JobRow = Prisma.JobGetPayload<{ include: typeof jobParts }>;

/** Locks the booking until the transaction ends. Every change to a booking or its job starts here. */
export async function lockBooking(tx: Prisma.TransactionClient, user: User, id: number) {
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
  const booking = await tx.booking.findFirst({ where: { id, ...visibleTo(user) }, include: bookingParts });
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.");
  return booking;
}

export async function lockJob(tx: Prisma.TransactionClient, user: User, id: number) {
  const missing = new ApiError(404, "NOT_FOUND", "Job not found.");
  const found = await tx.job.findFirst({ where: { id, booking: visibleTo(user) }, select: { bookingId: true } });
  if (!found) throw missing;
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${found.bookingId} FOR UPDATE`;
  const job = await tx.job.findFirst({ where: { id, booking: visibleTo(user) }, include: jobParts }); // again, now that nobody else can change it
  if (!job) throw missing;
  return job;
}

/** Saves a reading for both the booking side and the workshop, whose service plan counts the same hours. */
export async function saveMeter(tx: Prisma.TransactionClient, equipmentId: number, hours: Prisma.Decimal | string) {
  const { code } = await tx.equipment.update({ where: { id: equipmentId }, data: { meterHours: hours } });
  await tx.servicePlan.updateMany({ where: { machine_code: code, meter_hours: { lt: hours } }, data: { meter_hours: hours } });
}

/** An engine cannot run longer than the clock. Up to 24 hours always pass, because a job may be entered after it was done. */
export function checkHours(job: Pick<Job, "startedAt" | "meterStart">, meterEnd: Prisma.Decimal | string) {
  const most = Math.max(24, Math.ceil((Date.now() - job.startedAt.getTime()) / 3_600_000));
  const highest = job.meterStart.plus(most);
  if (highest.lt(meterEnd)) {
    throw new ApiError(422, "TOO_MANY_HOURS", `This reading is more than ${most} hours above the start (${job.meterStart.toFixed(2)}). Check the meter again.`, { highest_reading: highest.toFixed(2) });
  }
}

/** Work is over, so its machines and operator can be promised again. The times become what really happened. After a hire the machines still come back and are checked. */
export async function releaseBooking(tx: Prisma.TransactionClient, booking: BookingRow, startedAt: Date) {
  const now = new Date();
  const drive = (booking.travelMinutes ?? 30) * 60_000;
  const early = !booking.startAt || startedAt < booking.startAt;
  const startAt = early ? startedAt : booking.startAt!;
  const endAt = booking.endAt && booking.endAt < now ? booking.endAt : now;
  await tx.slot.updateMany({ where: { bookingId: booking.id, active: true }, data: { released: true, returnUntil: null, readyAt: null, ...(early && { busyFrom: new Date(startAt.getTime() - drive) }), busyUntil: new Date(Math.max(endAt.getTime() + drive, startAt.getTime() + 1)) } });
  await tx.booking.update({ where: { id: booking.id }, data: { startAt, endAt: new Date(Math.max(endAt.getTime(), startAt.getTime() + 1)) } });
  if (!isHire(booking.basis)) return;
  // Counted from the real end, and never longer than what was kept free for it.
  const holds = holdsAfter(localDay(endAt), await buffersFor(tx, booking.slots.map((s) => s.resource.kind)));
  for (const s of booking.slots) {
    const hold = holds.get(s.resource.kind);
    if (!s.readyAt || !s.returnUntil || !hold) continue;
    const readyAt = s.readyAt < hold.readyAt ? s.readyAt : hold.readyAt;
    if (readyAt <= now || readyAt <= s.busyFrom) continue;
    await tx.slot.update({ where: { id: s.id }, data: { released: false, busyFrom: s.busyFrom, busyUntil: readyAt, readyAt, returnUntil: s.returnUntil < hold.returnUntil ? s.returnUntil : hold.returnUntil } });
  }
}

/** Puts a corrected reading on the machine and in its service plan, also when it is lower. */
export async function setMeter(tx: Prisma.TransactionClient, equipmentId: number, hours: Prisma.Decimal | string) {
  const { code } = await tx.equipment.update({ where: { id: equipmentId }, data: { meterHours: hours } });
  await tx.servicePlan.updateMany({ where: { machine_code: code }, data: { meter_hours: hours } });
}

/** Refuses a change based on an old copy of the job, such as one saved offline. */
export function checkVersion(req: Request, job: JobRow) {
  const sent = /^"?(\d{1,9})"?$/.exec(req.get("If-Match") ?? "")?.[1];
  if (!sent) throw new ApiError(422, "VERSION_REQUIRED", "Send the job version in the If-Match header.");
  if (Number(sent) !== job.version) {
    throw new ApiError(409, "STALE_VERSION", "This job has changed. Load it again.", { version: job.version });
  }
}

export function checkStatus(job: JobRow, needed: JobRow["status"]) {
  if (job.status !== needed) {
    throw new ApiError(409, "WRONG_STATUS", `This needs a job that is ${needed.toLowerCase().replaceAll("_", " ")}.`, {
      status: job.status.toLowerCase(),
    });
  }
}

const METERED: Record<Service, ResourceKind> = {
  TRACTOR: "TRACTOR", ROTAVATOR: "TRACTOR", SEED_DRILL: "TRACTOR", HARVESTER: "HARVESTER", STRAW_REAPER: "STRAW_REAPER",
};
/** The machine whose hour meter the operator reads. */
export const meteredMachine = (booking: BookingRow) =>
  booking.slots.find((s) => s.resource.kind === METERED[booking.service])?.resource.equipment ?? null;

const iso = (d: Date | null) => d?.toISOString() ?? null;
const amount = (d: Prisma.Decimal | null) => d?.toFixed(2) ?? null;

export function bookingView(b: BookingRow) {
  const machine = meteredMachine(b);
  const operator = b.slots.find((s) => s.resource.kind === "OPERATOR");
  const lastBack = b.slots.reduce<(typeof b.slots)[number] | null>((last, s) => (s.readyAt && (!last || s.readyAt > last.readyAt!) ? s : last), null);
  const { farmer } = b.field;
  return {
    id: b.id,
    status: b.status.toLowerCase(),
    service: b.service.toLowerCase(),
    requested_date: fromDate(b.requestedDate),
    received_at: iso(b.receivedAt),
    leave_at: iso(operator?.busyFrom ?? null), // travel included
    back_at: iso(operator?.busyUntil ?? null),
    start_at: iso(b.startAt),
    end_at: iso(b.endAt),
    rate: amount(b.rate),
    basis: b.basis.toLowerCase(),
    units: b.units, // weeks or months of a hire
    discount_percent: b.discountPercent, // already taken off the rate
    return_until: iso(lastBack?.returnUntil ?? null),
    ready_at: iso(lastBack?.readyAt ?? null), // when all machines of a hire can go out again
    farmer: { id: farmer.id, name: farmer.name, phone: farmer.phone, village: farmer.village, has_account: farmer.userId !== null },
    field: { id: b.field.id, name: b.field.name, crop: b.crop ?? b.field.crop, area_acres: amount(b.acres ?? b.field.areaAcres) },
    group: b.group,
    request_id: b.requestId,
    wait_reason: b.waitReason,
    continues_id: b.continuesId, // the booking whose unfinished work this is
    resource_ids: b.slots.map((s) => s.resourceId),
    resources: b.slots.map(({ resource: r }) => ({
      id: r.id, kind: r.kind.toLowerCase(), name: r.equipment?.code ?? r.operator?.name ?? null,
    })),
    meter: machine && { equipment_id: machine.id, equipment: machine.code, last_reading: amount(machine.meterHours) },
  };
}

/** Hours worked without the lost time, acres done, or the weeks or months agreed for a hire. Null until the job is finished. */
export function billedQuantity(job: Pick<Job, "meterStart" | "meterEnd" | "earlierHours" | "idleHours" | "approvedIdleHours" | "actualAcres"> & { booking: { basis: Basis; units: number | null } }) {
  if (!job.meterEnd || !job.idleHours || !job.actualAcres) return null;
  if (isHire(job.booking.basis)) return new Prisma.Decimal(job.booking.units!);
  return job.booking.basis === "HOUR" ? job.meterEnd.minus(job.meterStart).plus(job.earlierHours).minus(job.approvedIdleHours ?? job.idleHours) : job.actualAcres;
}

/** What the farmer is asked to accept. Final once the job is approved. */
function billing(job: JobRow) {
  const quantity = billedQuantity(job);
  if (!quantity) return null;
  const { basis, rate } = job.booking;
  return { basis: basis.toLowerCase(), quantity: amount(quantity), rate: amount(rate), amount: amount(quantity.times(rate)) };
}

export function jobView(job: JobRow) {
  return {
    id: job.id,
    booking_id: job.bookingId,
    status: job.status.toLowerCase(),
    version: job.version,
    meter_start: amount(job.meterStart),
    meter_end: amount(job.meterEnd),
    earlier_hours: amount(job.earlierHours), // on a machine that was replaced
    idle_hours: amount(job.idleHours),
    idle_reason: job.idleReason,
    approved_idle_hours: amount(job.approvedIdleHours),
    pauses: job.pauses.map((p) => ({ id: p.id, reason: p.reason.toLowerCase(), note: p.note, started_at: iso(p.startedAt), ended_at: iso(p.endedAt), hours: amount(p.hours) })),
    actual_acres: amount(job.actualAcres),
    note: job.note,
    photo_id: job.photoId,
    photos: job.photos.map((p) => ({ id: p.id, filename: p.filename, content_type: p.contentType, uploaded_at: iso(p.uploadedAt) })),
    started_at: iso(job.startedAt),
    finished_at: iso(job.finishedAt),
    disputed_at: iso(job.disputedAt),
    dispute_reason: job.disputeReason,
    approved_at: iso(job.approvedAt),
    approved_by: job.approvedById,
    approval_basis: job.approvalBasis?.toLowerCase() ?? null,
    farmer_confirmed: job.farmerConfirmed,
    resolution_reason: job.resolutionReason,
    billing: billing(job),
  };
}
