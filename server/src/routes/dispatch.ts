import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { continueBooking, logBooking, queueBooking, queuePlace, service, waitingLonger } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { once, writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { day, dayEnd, dayStart, decimal, id as recordId, quantity, toDate, today } from "../lib/input.js";
import { NEEDS, checkResources, listOperators, resourceView } from "../lib/machines.js";
import { notify } from "../lib/notices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { DEFAULT_TRAVEL_MINUTES, fitTravel, travelTo, villageKey } from "../lib/travel.js";
import { OFFICE, bookingParts, bookingView, checkHours, jobParts, jobView, lockBooking, meteredMachine, saveMeter, type BookingRow } from "../lib/work.js";
import { lockGroup } from "./groups.js";
import { lockRequest } from "./requests.js";

/** The office side of bookings: the queue, giving machines, moving and cancelling. */
export const dispatchRouter = Router();
const office = requireRole(...OFFICE);
const recordNumber = z.int().positive().max(2147483647);
const localDay = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const createBody = z.strictObject({
  field_id: recordNumber,
  service,
  requested_date: day,
  crop: text(50).optional(),
  request_id: recordNumber.optional(),
  group_id: recordNumber.optional(),
  follow_up_id: recordNumber.optional(),
});

dispatchRouter.post("/", office, async (req, res) => {
  const body = createBody.parse(req.body);
  const reply = await writeOnce(req, "bookings", body, 201, async (tx, userId) => {
    if (body.requested_date < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
    const field = await tx.field.findUnique({ where: { id: body.field_id } });
    if (!field) throw new ApiError(404, "NOT_FOUND", "Field not found.");
    const request = body.request_id ? await lockRequest(tx, body.request_id) : null;
    if (request?.status === "CLOSED") throw new ApiError(409, "WRONG_STATUS", "This request is closed.");
    // A request gives an early place in the queue once. The person who asked may book more with it, nobody else.
    if (request?.status === "CONVERTED" && (await tx.farmer.findUnique({ where: { id: field.farmerId } }))?.phone !== request.phone) {
      throw new ApiError(409, "REQUEST_USED", `RQ-${request.id} is already booked for someone else.`);
    }
    const group = body.group_id ? await lockGroup(tx, body.group_id) : null;
    if (group && group.bookings.length >= group.families) throw new ApiError(409, "GROUP_FULL", `All ${group.families} families of this group are booked.`);
    if (group && group.service !== body.service) throw new ApiError(422, "WRONG_SERVICE", "The group agreed a rate for other work.");
    const { basis, rate } = await tx.serviceRate.findUniqueOrThrow({ where: { service: body.service } });

    const booking = await queueBooking(tx, userId, {
      field, service: body.service, requestedDate: body.requested_date, crop: body.crop,
      basis, rate: group?.agreedRate ?? rate, requestId: request?.id, groupId: group?.id,
      receivedAt: group?.receivedAt ?? request?.receivedAt ?? new Date(),
    });
    if (request) await tx.request.update({ where: { id: request.id }, data: { status: "CONVERTED" } });
    if (body.follow_up_id) {
      if (body.service !== "STRAW_REAPER") throw new ApiError(422, "WRONG_SERVICE", "A harvest is followed by a straw reaper.");
      const { count } = await tx.followUp.updateMany({
        where: { id: body.follow_up_id, reaperId: null, harvest: { field: { farmerId: field.farmerId } } }, data: { status: "BOOKED", reaperId: booking.id },
      });
      if (!count) throw new ApiError(409, "WRONG_STATUS", "This harvest already has a straw reaper booking.");
    }
    return { ...bookingView(booking), queue_place: await queuePlace(tx, booking) };
  });
  res.status(reply.status).json(reply.body);
});

/** One booking with everything the office needs on one page. */
dispatchRouter.get("/:id", office, async (req, res) => {
  const booking = await db.booking.findUnique({
    where: { id: recordId.parse(req.params.id) },
    include: {
      ...bookingParts,
      job: { include: { ...jobParts, invoiceLines: { where: { active: true }, select: { invoice: true } } } },
      continuedBy: { select: { id: true } },
      events: { include: { user: { select: { name: true } } }, orderBy: { id: "asc" } },
    },
  });
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.");
  const invoice = booking.job?.invoiceLines[0]?.invoice;
  const travel = await travelTo(db, booking.field.farmer.village);
  res.json({
    booking: bookingView(booking),
    queue_place: await queuePlace(db, booking),
    continued_by: booking.continuedBy?.id ?? null,
    travel_minutes: travel ?? DEFAULT_TRAVEL_MINUTES,
    travel_saved: travel !== null,
    job: booking.job && jobView(booking.job),
    invoice: invoice ? { id: invoice.id, paid: invoice.paid.gte(invoice.total) } : null,
    events: booking.events.map((e) => ({ id: e.id, action: e.action, detail: e.detail, by: e.user.name, at: e.createdAt.toISOString() })),
  });
});

const changeBody = z
  .strictObject({ field_id: recordNumber.optional(), service: service.optional(), requested_date: day.optional(), crop: text(50).optional() })
  .refine((b) => Object.keys(b).length > 0, "Send at least one change.");
/** Corrects a waiting booking without losing its place. A scheduled one goes back to the queue first, because its machines may no longer fit. */
dispatchRouter.post("/:id/change", office, async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = changeBody.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await writeOnce(req, `bookings/${id}/change`, body, 200, async (tx) => {
    const booking = await lockBooking(tx, user, id);
    if (booking.status !== "QUEUED") throw new ApiError(409, "WRONG_STATUS", "Return the booking to the queue first.", { status: booking.status.toLowerCase() });
    if (body.requested_date && body.requested_date < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
    const field = body.field_id ? await tx.field.findFirst({ where: { id: body.field_id, farmerId: booking.field.farmerId } }) : null;
    if (body.field_id && !field) throw new ApiError(404, "NOT_FOUND", "This farmer has no such field.");
    const newService = body.service && body.service !== booking.service ? body.service : null;
    if (newService && (booking.groupId || (await tx.followUp.findUnique({ where: { reaperId: id } })))) {
      throw new ApiError(422, "WRONG_SERVICE", "The work of a group or a harvest follow-up cannot change. Cancel it and book again.");
    }
    const price = newService && (await tx.serviceRate.findUniqueOrThrow({ where: { service: newService } }));
    const updated = await tx.booking.update({
      where: { id }, include: bookingParts,
      data: {
        fieldId: field?.id, crop: body.crop ?? field?.crop, requestedDate: body.requested_date && toDate(body.requested_date),
        ...(price && { service: price.service, basis: price.basis, rate: price.rate }),
      },
    });
    const detail = [newService && `work: ${newService.toLowerCase().replaceAll("_", " ")}`, field && `field: ${field.areaAcres.toFixed(2)} acres`, body.requested_date && `wanted: ${body.requested_date}`, body.crop && `crop: ${body.crop}`];
    await logBooking(tx, id, user.id, "changed", detail.filter(Boolean).join(", "));
    return bookingView(updated);
  });
  res.status(reply.status).json(reply.body);
});

const instant = z.iso.datetime({ offset: true }).transform((v) => new Date(v));
const times = { start_at: instant, end_at: instant, travel_minutes: z.coerce.number().int().min(0).max(240).optional() };
type Times = { start_at: Date; end_at: Date; travel_minutes: number };
const MINUTE = 60_000;
/** Travel to the field and back is part of the time a machine is taken. */
function busyTime({ start_at, end_at, travel_minutes }: Times) {
  const length = end_at.getTime() - start_at.getTime();
  if (length <= 0 || length > 24 * 60 * MINUTE) throw new ApiError(422, "BAD_TIME", "The end must be after the start, within 24 hours.");
  return { from: new Date(start_at.getTime() - travel_minutes * MINUTE), until: new Date(end_at.getTime() + travel_minutes * MINUTE) };
}

/** Which machines and operators are free for a booking at a time, and why the others are not. */
dispatchRouter.get("/:id/options", office, async (req, res) => {
  const booking = await db.booking.findUnique({ where: { id: recordId.parse(req.params.id) }, include: bookingParts });
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.");
  const query = z.object(times).parse(req.query);
  await listOperators(db);
  const saved = await travelTo(db, booking.field.farmer.village);
  const travel_minutes = query.travel_minutes ?? saved ?? DEFAULT_TRAVEL_MINUTES;
  const work = { start: query.start_at, end: query.end_at, village: booking.field.farmer.village, travel: travel_minutes };
  const resources = await checkResources(db, NEEDS[booking.service], busyTime({ ...query, travel_minutes }), booking.id, work);
  res.json({
    needs: NEEDS[booking.service].map((k) => k.toLowerCase()),
    travel_minutes,
    travel_saved: saved !== null,
    waiting_longer: await waitingLonger(db, booking, localDay(query.start_at)),
    resources: resources.map(resourceView),
  });
});

const scheduleBody = z.strictObject({ ...times, resource_ids: z.array(recordNumber).min(1).max(5), early_reason: text(500).optional() });

dispatchRouter.post("/:id/schedule", office, async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = scheduleBody.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, user, id);
    return once(tx, req, `bookings/${id}/schedule`, body, 200, async () => {
      if (booking.status !== "QUEUED" && booking.status !== "SCHEDULED") {
        throw new ApiError(409, "WRONG_STATUS", "This booking can no longer be scheduled.", { status: booking.status.toLowerCase() });
      }
      if (body.end_at <= new Date()) throw new ApiError(422, "PAST_DATE", "This time has already passed.");
      const { village } = booking.field.farmer;
      const saved = await travelTo(tx, village);
      const travel_minutes = body.travel_minutes ?? saved ?? DEFAULT_TRAVEL_MINUTES;
      // The first time someone enters is remembered for the village. Later ones only change this booking.
      if (saved === null && body.travel_minutes !== undefined) {
        await tx.village.upsert({ where: { key: villageKey(village) }, update: {}, create: { key: villageKey(village), travelMinutes: travel_minutes } });
      }
      const busy = busyTime({ ...body, travel_minutes });
      const ids = [...new Set(body.resource_ids)].sort((a, b) => a - b);
      const held = booking.slots.map((s) => s.resourceId);
      // Everyone who books takes these locks in the same order, so the check below stays true until we save.
      await lockResources(tx, [...ids, ...held]);
      await tx.$queryRaw`SELECT u.id FROM users u JOIN resources r ON r.operator_id = u.id WHERE r.id IN (${Prisma.join(ids)}) ORDER BY u.id FOR UPDATE OF u`;
      const needs = NEEDS[booking.service];
      const work = { start: body.start_at, end: body.end_at, village, travel: travel_minutes };
      const chosen = (await checkResources(tx, needs, busy, id, work)).filter((r) => ids.includes(r.id));
      if (chosen.length !== ids.length || chosen.map((r) => r.kind).sort().join() !== [...needs].sort().join()) {
        throw new ApiError(422, "WRONG_RESOURCES", `Choose one of each: ${needs.map((k) => k.toLowerCase().replaceAll("_", " ")).join(", ")}.`);
      }
      const taken = chosen.filter((r) => r.reason);
      if (taken.length) {
        throw new ApiError(409, "RESOURCE_BUSY", `${taken.map((r) => r.name).join(", ")} cannot be used at this time.`, { resource_ids: taken.map((r) => r.id) });
      }
      const waiting = booking.status === "QUEUED" ? await waitingLonger(tx, booking, localDay(body.start_at)) : 0;
      if (waiting && !body.early_reason) {
        throw new ApiError(422, "REASON_REQUIRED", `${waiting} asked earlier. Write why this one goes first.`, { waiting_longer: waiting });
      }
      await tx.slot.updateMany({ where: { bookingId: id, active: true }, data: { active: false } });
      if (booking.startAt) for (const resourceId of held) await fitTravel(tx, resourceId, booking.startAt); // the work next to the old time
      await tx.booking.update({ where: { id }, data: { status: "SCHEDULED", startAt: body.start_at, endAt: body.end_at, travelMinutes: travel_minutes, waitReason: null } });
      await tx.slot.createMany({ data: ids.map((resourceId) => ({ bookingId: id, resourceId, busyFrom: body.start_at, busyUntil: body.end_at, released: true })) });
      for (const resourceId of ids) await fitTravel(tx, resourceId, body.start_at, id);
      const names = chosen.map((r) => r.name).join(", ");
      await logBooking(tx, id, user.id, "scheduled", body.early_reason && waiting ? `${names}. Served early: ${body.early_reason}` : names);
      await notify(tx, "CONFIRMED", booking.field.farmerId, { bookingId: id });
      return bookingView(await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingParts }));
    });
  }, { timeout: 15_000 });
  res.status(reply.status).json(reply.body);
});

/** One day for every machine and operator: what they do, and why they cannot work. */
export const scheduleRouter = Router();
scheduleRouter.get("/", office, async (req, res) => {
  const { date } = z.object({ date: day.default(() => today()) }).parse(req.query);
  const busy = { from: dayStart(date), until: dayEnd(date) };
  await listOperators(db);
  const kinds = [...new Set(Object.values(NEEDS).flat())];
  const [resources, bookings] = await Promise.all([
    checkResources(db, kinds, busy),
    db.booking.findMany({
      where: { status: { in: ["SCHEDULED", "IN_PROGRESS", "COMPLETED"] }, slots: { some: { active: true, busyFrom: { lt: busy.until }, busyUntil: { gt: busy.from } } } },
      include: bookingParts,
      orderBy: { startAt: "asc" },
    }),
  ]);
  res.json({ resources: resources.filter((r) => r.reason !== "stopped").map(resourceView), bookings: bookings.map(bookingView) });
});

const swapBody = z.strictObject({ resource_id: recordNumber, old_meter_end: quantity(7), new_meter_start: quantity(7), until: instant });
/** A machine broke down in the middle of a job. Another of the same kind finishes it, and both keep their own readings. */
dispatchRouter.post("/:id/swap", office, async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = swapBody.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, user, id);
    return once(tx, req, `bookings/${id}/swap`, body, 200, async () => {
      const job = await tx.job.findUnique({ where: { bookingId: id } });
      const old = meteredMachine(booking);
      if (!job || job.status !== "RUNNING" || !old) throw new ApiError(409, "WRONG_STATUS", "Only running work can move to another machine.");
      const slot = booking.slots.find((s) => s.resource.equipmentId === old.id)!;
      const now = new Date();
      if (body.until <= now || body.until.getTime() - now.getTime() > 24 * 60 * MINUTE) throw new ApiError(422, "BAD_TIME", "Choose an end within the next 24 hours.");
      const ids = [slot.resourceId, body.resource_id].sort((a, b) => a - b);
      await tx.$queryRaw`SELECT id FROM resources WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
      const next = (await checkResources(tx, [slot.resource.kind], { from: now, until: body.until }, id)).find((r) => r.id === body.resource_id && r.id !== slot.resourceId);
      if (!next) throw new ApiError(422, "WRONG_RESOURCES", "Choose another machine of the same kind.");
      if (next.reason) throw new ApiError(409, "RESOURCE_BUSY", `${next.name} cannot be used at this time.`, { resource_ids: [next.id] });
      const machine = (await tx.resource.findUniqueOrThrow({ where: { id: next.id }, include: { equipment: true } })).equipment!;
      if (await tx.job.findFirst({ where: { equipmentId: machine.id, status: "RUNNING" } })) throw new ApiError(409, "MACHINE_IN_USE", `${machine.code} is still running another job.`);
      const tooLow = (code: string, last: Prisma.Decimal) => new ApiError(422, "METER_TOO_LOW", `The last reading for ${code} was ${last.toFixed(2)}.`, { last_reading: last.toFixed(2) });
      if (job.meterStart.gt(body.old_meter_end)) throw tooLow(old.code, job.meterStart);
      checkHours(job, body.old_meter_end);
      if (machine.meterHours?.gt(body.new_meter_start)) throw tooLow(machine.code, machine.meterHours);

      const worked = new Prisma.Decimal(body.old_meter_end).minus(job.meterStart);
      await tx.jobPart.create({ data: { jobId: job.id, equipmentId: old.id, meterStart: job.meterStart, meterEnd: body.old_meter_end } });
      await saveMeter(tx, old.id, body.old_meter_end);
      await saveMeter(tx, machine.id, body.new_meter_start);
      await tx.job.update({ where: { id: job.id }, data: { equipmentId: machine.id, meterStart: body.new_meter_start, earlierHours: { increment: worked }, version: { increment: 1 } } });
      await tx.slot.update({ where: { id: slot.id }, data: { active: false } });
      await tx.slot.create({ data: { bookingId: id, resourceId: next.id, busyFrom: now, busyUntil: body.until } });
      // The operator and the drill stay with the job. If someone else booked them, the overlap rule refuses the whole change.
      await tx.slot.updateMany({ where: { bookingId: id, active: true, busyUntil: { lt: body.until } }, data: { busyUntil: body.until } });
      if (booking.endAt && booking.endAt < body.until) await tx.booking.update({ where: { id }, data: { endAt: body.until } });
      await logBooking(tx, id, user.id, "swapped", `${old.code} to ${machine.code}`);
      return bookingView(await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingParts }));
    });
  }, { timeout: 15_000 });
  res.status(reply.status).json(reply.body);
});

const lockResources = (tx: Prisma.TransactionClient, ids: number[]) =>
  tx.$queryRaw`SELECT id FROM resources WHERE id IN (${Prisma.join([...new Set(ids)].sort((x, y) => x - y))}) ORDER BY id FOR UPDATE`;
/** Lets go of the machines of scheduled bookings. The work before and after gets its drive to the yard back. */
async function freeSlots(tx: Prisma.TransactionClient, bookings: BookingRow[]) {
  const slots = bookings.flatMap((b) => b.slots);
  if (!slots.length) return;
  await lockResources(tx, slots.map((s) => s.resourceId));
  await tx.slot.updateMany({ where: { id: { in: slots.map((s) => s.id) } }, data: { active: false } });
  for (const b of bookings) for (const s of b.slots) if (b.startAt) await fitTravel(tx, s.resourceId, b.startAt);
}

/** Rain, a breakdown or a missing operator: back to the queue, all or none. The place stays, because the request time stays. */
export async function requeue(tx: Prisma.TransactionClient, user: User, bookingIds: number[], reason: string) {
  const ids = [...new Set(bookingIds)].sort((a, b) => a - b);
  const bookings: BookingRow[] = [];
  for (const id of ids) {
    const booking = await lockBooking(tx, user, id);
    if (booking.status !== "SCHEDULED") throw new ApiError(409, "WRONG_STATUS", `BK-${id} is no longer scheduled. Nothing was moved.`, { booking_id: id });
    await logBooking(tx, id, user.id, "requeued", reason);
    const code = meteredMachine(booking)?.code;
    const broken = code && (await tx.maintenanceTicket.findFirst({ where: { machine_code: code, kind: "breakdown", status: { not: "fixed" } } }));
    await notify(tx, broken ? "BREAKDOWN" : "RAIN", booking.field.farmerId, { bookingId: id }, booking.startAt);
    bookings.push(booking);
  }
  await freeSlots(tx, bookings);
  await tx.booking.updateMany({ where: { id: { in: ids } }, data: { status: "QUEUED", startAt: null, endAt: null, travelMinutes: null, waitReason: reason } });
  return ids;
}
dispatchRouter.post("/requeue", office, async (req, res) => {
  const body = z.strictObject({ booking_ids: z.array(recordNumber).min(1).max(100), reason: text(500) }).parse(req.body);
  const { user } = currentAuth(req);
  const reply = await writeOnce(req, "bookings/requeue", body, 200, async (tx) => ({ booking_ids: await requeue(tx, user, body.booking_ids, body.reason) }));
  res.status(reply.status).json(reply.body);
});

/** Work that was finished with a part of the field left. The rest goes back to the queue at the old place, once. */
dispatchRouter.post("/:id/continue", office, async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ acres: decimal(6, 2), reason: text(500) }).parse(req.body);
  const { user } = currentAuth(req);
  const reply = await writeOnce(req, `bookings/${id}/continue`, body, 201, async (tx) => {
    const booking = await lockBooking(tx, user, id);
    const job = await tx.job.findUnique({ where: { bookingId: id } });
    if (!job || job.status === "RUNNING" || job.status === "STOPPED") throw new ApiError(409, "WRONG_STATUS", "Only finished work can leave something for later.");
    if (await tx.booking.findUnique({ where: { continuesId: id } })) throw new ApiError(409, "ALREADY_CONTINUED", "The rest of this work is already booked.");
    const next = await continueBooking(tx, user.id, booking, body.reason, new Prisma.Decimal(body.acres));
    return { ...bookingView(next), queue_place: await queuePlace(tx, next) };
  });
  res.status(reply.status).json(reply.body);
});

dispatchRouter.post("/:id/cancel", office, async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ reason: text(500) }).parse(req.body);
  const { user } = currentAuth(req);
  const reply = await writeOnce(req, `bookings/${id}/cancel`, body, 200, async (tx) => {
    const booking = await lockBooking(tx, user, id);
    const { status, field, startAt } = booking;
    if (status !== "QUEUED" && status !== "SCHEDULED") {
      throw new ApiError(409, "WRONG_STATUS", "Work that has started cannot be cancelled.", { status: status.toLowerCase() });
    }
    await freeSlots(tx, [booking]);
    await logBooking(tx, id, user.id, "cancelled", body.reason);
    await notify(tx, "CANCELLED", field.farmerId, { bookingId: id }, startAt);
    // A cancelled straw reaper puts the stubble at risk again.
    await tx.followUp.updateMany({ where: { reaperId: id }, data: { reaperId: null, status: "OPEN" } });
    return bookingView(await tx.booking.update({ where: { id }, data: { status: "CANCELLED", startAt: null, endAt: null }, include: bookingParts }));
  });
  res.status(reply.status).json(reply.body);
});
