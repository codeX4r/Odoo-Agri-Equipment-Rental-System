import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { continueBooking, lockResources, logBooking, placeOf, queueBooking, queuePlace, reserve, service, waitingLonger } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { linkFollowUp, linkReapers } from "../lib/follow-ups.js";
import { hirePlan, isHire } from "../lib/hire.js";
import { once, writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { day, dayEnd, dayStart, decimal, id as recordId, localDay, quantity, toDate, today } from "../lib/input.js";
import { NEEDS, checkResources, checkWithOperators, resourceView } from "../lib/machines.js";
import { notify, notifyAll } from "../lib/notices.js";
import { priceFor } from "../lib/prices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { DEFAULT_TRAVEL_MINUTES, fitTravel, travelTo, villageKey } from "../lib/travel.js";
import { OFFICE, bookingParts, bookingView, checkHours, jobParts, jobView, lockBooking, meteredMachine, saveMeter, visibleTo, type BookingRow } from "../lib/work.js";
import { lockGroup } from "./groups.js";
import { usableRequest } from "./requests.js";

/** The office side of bookings: the queue, giving machines, moving and cancelling. */
export const dispatchRouter = Router();
const office = requireRole(...OFFICE);
const recordNumber = z.int().positive().max(2147483647);

const createBody = z.strictObject({
  field_id: recordNumber,
  service,
  requested_date: day,
  crop: text(50).optional(),
  request_id: recordNumber.optional(),
  group_id: recordNumber.optional(),
  follow_up_id: recordNumber.optional(),
});

/** Puts one machine in the queue. */
async function queueOne(tx: Prisma.TransactionClient, userId: number, body: z.output<typeof createBody>) {
  if (body.requested_date < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
  const field = await tx.field.findUnique({ where: { id: body.field_id } });
  if (!field) throw new ApiError(404, "NOT_FOUND", "Field not found.");
  const request = body.request_id ? await usableRequest(tx, body.request_id, field.farmerId) : null;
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
    await linkFollowUp(tx, body.follow_up_id, field.farmerId, booking.id);
  } else await linkReapers(tx, [booking]);
  return booking;
}

dispatchRouter.post("/", office, async (req, res) => {
  const body = createBody.parse(req.body);
  const reply = await writeOnce(req, "bookings", body, 201, async (tx, userId) => {
    const booking = await queueOne(tx, userId, body);
    return { ...bookingView(booking), queue_place: await queuePlace(tx, booking) };
  });
  res.status(reply.status).json(reply.body);
});

/** Several machines for the same day, without a time yet. All are queued, or none. */
const togetherBody = createBody.omit({ service: true }).extend({ services: z.array(service).min(1).max(5) });
dispatchRouter.post("/together", office, async (req, res) => {
  const { services, follow_up_id, ...common } = togetherBody.parse(req.body);
  const reply = await writeOnce(req, "bookings/together", { services, follow_up_id, ...common }, 201, async (tx, userId) => {
    const items = [];
    const reaper = services.indexOf("STRAW_REAPER"); // one of them answers the harvest
    for (const [index, one] of services.entries()) items.push(bookingView(await queueOne(tx, userId, { ...common, service: one, ...(index === reaper && follow_up_id && { follow_up_id }) })));
    return { items };
  }, 30_000);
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
    // A hire stays a hire, at the price of the new machine. Other work gets its usual price.
    const usual = newService && (await tx.serviceRate.findUniqueOrThrow({ where: { service: newService } }));
    const price = newService && usual && (isHire(booking.basis) ? { ...(await priceFor(tx, newService, booking.basis)), service: newService } : usual);
    const updated = await tx.booking.update({
      where: { id }, include: bookingParts,
      data: {
        fieldId: field?.id, crop: body.crop ?? field?.crop, requestedDate: body.requested_date && toDate(body.requested_date),
        ...(price && { service: price.service, basis: price.basis, rate: price.rate, discountPercent: 0 }),
      },
    });
    if (newService) await linkReapers(tx, [updated]);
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
  return withDrive(start_at, end_at, travel_minutes);
}
const withDrive = (start: Date, end: Date, travel: number) => ({ from: new Date(start.getTime() - travel * MINUTE), until: new Date(end.getTime() + travel * MINUTE) });
/** The time as asked, or whole days and the days after them for a hire. */
async function planFor(tx: Prisma.TransactionClient, booking: BookingRow, { start_at, end_at, travel_minutes: travel }: Times) {
  const { village } = booking.field.farmer;
  if (isHire(booking.basis)) {
    const plan = await hirePlan(tx, booking.service, booking.basis, localDay(start_at), localDay(end_at));
    return { ...plan, village, travel, busy: withDrive(plan.start, plan.end, travel), queueDay: localDay(end_at) };
  }
  return { start: start_at, end: end_at, holds: undefined, units: undefined, village, travel, busy: busyTime({ start_at, end_at, travel_minutes: travel }), queueDay: localDay(start_at) };
}

/** Which machines and operators are free for a booking at a time, and why the others are not. */
dispatchRouter.get("/:id/options", office, async (req, res) => {
  const booking = await db.booking.findUnique({ where: { id: recordId.parse(req.params.id) }, include: bookingParts });
  if (!booking) throw new ApiError(404, "NOT_FOUND", "Booking not found.");
  const query = z.object(times).parse(req.query);
  const saved = await travelTo(db, booking.field.farmer.village);
  const travel_minutes = query.travel_minutes ?? saved ?? DEFAULT_TRAVEL_MINUTES;
  const plan = await planFor(db, booking, { ...query, travel_minutes });
  const [resources, waiting_longer] = await Promise.all([
    checkWithOperators(db, NEEDS[booking.service], plan.busy, booking.id, plan, plan.holds),
    waitingLonger(db, booking, plan.queueDay),
  ]);
  res.json({
    needs: NEEDS[booking.service].map((k) => k.toLowerCase()),
    travel_minutes,
    travel_saved: saved !== null,
    waiting_longer,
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
      const plan = await planFor(tx, booking, { ...body, travel_minutes });
      const ids = [...new Set(body.resource_ids)].sort((a, b) => a - b);
      const held = booking.slots.map((s) => s.resourceId);
      await lockResources(tx, [...ids, ...held]);
      const needs = NEEDS[booking.service];
      const chosen = (await checkResources(tx, needs, plan.busy, id, plan, plan.holds)).filter((r) => ids.includes(r.id));
      if (chosen.length !== ids.length || chosen.map((r) => r.kind).sort().join() !== [...needs].sort().join()) {
        throw new ApiError(422, "WRONG_RESOURCES", `Choose one of each: ${needs.map((k) => k.toLowerCase().replaceAll("_", " ")).join(", ")}.`);
      }
      const taken = chosen.filter((r) => r.reason);
      if (taken.length) {
        throw new ApiError(409, "RESOURCE_BUSY", `${taken.map((r) => r.name).join(", ")} cannot be used at this time.`, { resource_ids: taken.map((r) => r.id) });
      }
      const waiting = booking.status === "QUEUED" ? await waitingLonger(tx, booking, plan.queueDay) : 0;
      if (waiting && !body.early_reason) {
        throw new ApiError(422, "REASON_REQUIRED", `${waiting} asked earlier. Write why this one goes first.`, { waiting_longer: waiting });
      }
      await reserve(tx, booking, chosen, plan);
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
  const kinds = [...new Set(Object.values(NEEDS).flat())];
  const [resources, bookings] = await Promise.all([
    checkWithOperators(db, kinds, busy),
    db.booking.findMany({
      // A finished hire still keeps its machines for some days, but there is no work on them.
      where: { status: { in: ["SCHEDULED", "IN_PROGRESS", "COMPLETED"] }, OR: [{ basis: { notIn: ["WEEK", "MONTH"] } }, { endAt: { gt: busy.from } }], slots: { some: { active: true, busyFrom: { lt: busy.until }, busyUntil: { gt: busy.from } } } },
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
      // A hire goes on with the other machine to its last day, and that machine then comes back and is checked too.
      const until = isHire(booking.basis) && booking.endAt && booking.endAt > now ? booking.endAt : body.until;
      if (until === body.until && (until <= now || until.getTime() - now.getTime() > 24 * 60 * MINUTE)) throw new ApiError(422, "BAD_TIME", "Choose an end within the next 24 hours.");
      const ids = [slot.resourceId, body.resource_id].sort((a, b) => a - b);
      await tx.$queryRaw`SELECT id FROM resources WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
      const next = (await checkResources(tx, [slot.resource.kind], { from: now, until: slot.readyAt ?? until }, id)).find((r) => r.id === body.resource_id && r.id !== slot.resourceId);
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
      await tx.slot.create({ data: { bookingId: id, resourceId: next.id, busyFrom: now, busyUntil: slot.readyAt ?? until, returnUntil: slot.returnUntil, readyAt: slot.readyAt } });
      // The operator and the drill stay with the job. If someone else booked them, the overlap rule refuses the whole change.
      await tx.slot.updateMany({ where: { bookingId: id, active: true, busyUntil: { lt: until } }, data: { busyUntil: until } });
      if (booking.endAt && booking.endAt < until) await tx.booking.update({ where: { id }, data: { endAt: until } });
      await logBooking(tx, id, user.id, "swapped", `${old.code} to ${machine.code}`);
      return bookingView(await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingParts }));
    });
  }, { timeout: 15_000 });
  res.status(reply.status).json(reply.body);
});

/** Lets go of the machines of scheduled bookings. The work before and after gets its drive to the yard back. */
async function freeSlots(tx: Prisma.TransactionClient, bookings: BookingRow[]) {
  const slots = bookings.flatMap((b) => b.slots);
  if (!slots.length) return;
  await lockResources(tx, slots.map((s) => s.resourceId));
  await tx.slot.updateMany({ where: { id: { in: slots.map((s) => s.id) } }, data: { active: false } });
  await fitTravel(tx, bookings.flatMap(placeOf));
}

/** Rain, a breakdown or a missing operator: back to the queue, all or none. The place stays, because the request time stays. */
export async function requeue(tx: Prisma.TransactionClient, user: User, bookingIds: number[], reason: string) {
  const ids = [...new Set(bookingIds)].sort((a, b) => a - b);
  // Everything is read and saved together, because a rainy day can move a hundred bookings.
  await tx.$queryRaw`SELECT id FROM bookings WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
  const bookings = await tx.booking.findMany({ where: { id: { in: ids }, ...visibleTo(user) }, include: bookingParts, orderBy: { id: "asc" } });
  if (bookings.length !== ids.length) throw new ApiError(404, "NOT_FOUND", "Booking not found.");
  const moved = bookings.find((b) => b.status !== "SCHEDULED");
  if (moved) throw new ApiError(409, "WRONG_STATUS", `BK-${moved.id} is no longer scheduled. Nothing was moved.`, { booking_id: moved.id });
  const codes = bookings.flatMap((b) => meteredMachine(b)?.code ?? []);
  const broken = new Set((await tx.maintenanceTicket.findMany({ where: { machine_code: { in: codes }, kind: "breakdown", status: { not: "fixed" } }, select: { machine_code: true } })).map((t) => t.machine_code));
  await tx.bookingEvent.createMany({ data: ids.map((bookingId) => ({ bookingId, userId: user.id, action: "requeued", detail: reason })) });
  await notifyAll(tx, bookings.map((b) => ({ kind: broken.has(meteredMachine(b)?.code ?? "") ? "BREAKDOWN" : "RAIN", farmerId: b.field.farmerId, bookingId: b.id, wasAt: b.startAt })));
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
    if (isHire(booking.basis)) throw new ApiError(422, "NOTHING_LEFT", "A hire by the week or month has no rest to do later.");
    if (await tx.booking.findUnique({ where: { continuesId: id } })) throw new ApiError(409, "ALREADY_CONTINUED", "The rest of this work is already booked.");
    const next = await continueBooking(tx, user.id, booking, body.reason, new Prisma.Decimal(body.acres));
    return { ...bookingView(next), queue_place: await queuePlace(tx, next) };
  });
  res.status(reply.status).json(reply.body);
});

/** For the office, and for farmers with their own bookings. */
export async function cancelBooking(tx: Prisma.TransactionClient, user: User, id: number, reason: string) {
  const booking = await lockBooking(tx, user, id);
  const { status, field, startAt } = booking;
  if (status !== "QUEUED" && status !== "SCHEDULED") {
    throw new ApiError(409, "WRONG_STATUS", "Work that has started cannot be cancelled.", { status: status.toLowerCase() });
  }
  await freeSlots(tx, [booking]);
  await logBooking(tx, id, user.id, "cancelled", reason);
  await notify(tx, "CANCELLED", field.farmerId, { bookingId: id }, startAt);
  // A cancelled straw reaper puts the stubble at risk again.
  await tx.followUp.updateMany({ where: { reaperId: id }, data: { reaperId: null, status: "OPEN" } });
  return bookingView(await tx.booking.update({ where: { id }, data: { status: "CANCELLED", startAt: null, endAt: null }, include: bookingParts }));
}
dispatchRouter.post("/:id/cancel", office, async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ reason: text(500) }).parse(req.body);
  const { user } = currentAuth(req);
  const reply = await writeOnce(req, `bookings/${id}/cancel`, body, 200, (tx) => cancelBooking(tx, user, id, body.reason));
  res.status(reply.status).json(reply.body);
});
