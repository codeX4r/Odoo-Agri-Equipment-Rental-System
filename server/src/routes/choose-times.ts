import { Router as newRouter, type Request, type Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type Basis, type Booking, type Service } from "../generated/prisma/client.js";
import { lockResources, logBooking, queueBooking, reserve, service } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { linkFollowUp, linkReapers } from "../lib/follow-ups.js";
import { MAX_HOURS, dayTimes, hireAvailability, workHours } from "../lib/free-times.js";
import { checkHire, hireDays, lastReady } from "../lib/hire.js";
import { writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { addDays, day, decimal, id as recordId, localDay, today } from "../lib/input.js";
import { NEEDS, listOperators } from "../lib/machines.js";
import { notify } from "../lib/notices.js";
import { priceFor, type Price } from "../lib/prices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { settings } from "../lib/settings.js";
import { OFFICE, bookingParts, bookingView, lockBooking, type BookingRow } from "../lib/work.js";
import { isOpen, lockRequest, usableRequest } from "./requests.js";

const DAYS_SHOWN = 7;
/** Free days are listed further on than the times, so a full week can offer the next ones. */
const DAYS_LISTED = 35;
const DAYS_AHEAD = 90;
/** How far to look for the next free days of a hire. */
const DAYS_TO_LOOK = 60;
/** Upcoming machines one farmer can hold online, so a single account cannot keep the whole fleet. */
const MAX_BOOKED = 30;
/** Machines in one booking. */
const MAX_TOGETHER = 5;
const recordNumber = z.coerce.number().int().positive().max(2147483647);

/** The three ways to book: some hours, some acres, or whole days paid by the week or month. */
const unit = z.enum(["week", "month"]).transform((u) => u.toUpperCase() as "WEEK" | "MONTH");
const hours = z.coerce.number().int().min(1).max(MAX_HOURS);
const acres = decimal(6, 2).transform((v) => new Prisma.Decimal(v));

/** The price today, or the one already agreed for the same kind of booking when that is lower. */
function agreed(price: Price, queued: Booking | null): Price {
  if (!queued || queued.basis !== price.basis || queued.rate.gt(price.rate)) return price;
  return { ...price, rate: queued.rate, discountPercent: queued.discountPercent, fullRate: queued.discountPercent ? price.fullRate : queued.rate };
}
export const priceView = (p: Price, quantity: Prisma.Decimal | number) => ({
  basis: p.basis.toLowerCase(), rate: p.rate.toFixed(2), full_rate: p.fullRate.toFixed(2), discount_percent: p.discountPercent, estimate: p.rate.times(quantity).toFixed(2),
});
/** The part of one of several machines that share a field. The last takes what is left after rounding. */
function shareOf(all: Prisma.Decimal, count: number, place: number) {
  const part = all.div(count).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);
  return place === count - 1 ? all.minus(part.times(count - 1)) : part;
}
function checkAcres(wanted: Prisma.Decimal, most: Prisma.Decimal) {
  if (wanted.gt(most)) throw new ApiError(422, "BAD_ACRES", `This field has ${most.toFixed(2)} acres.`, { acres: most.toFixed(2) });
}
/** Machines wanted together, such as `rotavator,rotavator,harvester`. */
const together = z.array(service).min(1).max(MAX_TOGETHER);
const listed = z.string().transform((v) => v.split(",")).pipe(together);
const countOf = (services: Service[], one: Service) => services.filter((s) => s === one).length;

async function askedFor(farmer: { id: number }, fieldId: number, services: Service[], requestId?: number) {
  const [field, queued, , request] = await Promise.all([
    db.field.findFirst({ where: { id: fieldId, farmerId: farmer.id } }),
    db.booking.findMany({ where: { fieldId, service: { in: services }, status: "QUEUED" }, orderBy: { id: "asc" } }),
    listOperators(db),
    requestId ? db.request.findUnique({ where: { id: requestId }, select: { receivedAt: true } }) : null,
  ]);
  if (!field) throw new ApiError(404, "NOT_FOUND", "Field not found.");
  const work = waitingWork(queued);
  return { ...work, queued: work.queued ?? placeOfRequest(request), most: mostAcres(queued, field) };
}
/** Work asked for by phone keeps the place of that call, though nothing is in the queue yet. */
const placeOfRequest = (request: { receivedAt: Date } | null) => request && { id: 0, receivedAt: request.receivedAt };
/** The first waiting work of each service, and the earliest place in the queue. */
function waitingWork<B extends Pick<Booking, "id" | "service" | "receivedAt">>(rows: B[]) {
  const queuedOf = new Map<Service, B>();
  for (const b of rows) if (!queuedOf.has(b.service)) queuedOf.set(b.service, b);
  return { queuedOf, queued: [...queuedOf.values()].sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime())[0] ?? null };
}
const mostAcres = (queued: Pick<Booking, "acres">[], field: { areaAcres: Prisma.Decimal }) => Prisma.Decimal.min(field.areaAcres, ...queued.flatMap((b) => b.acres ?? []));

/** The hours until the slowest is done. Machines of the same kind share the acres. */
const longest = (services: Service[], wanted: Prisma.Decimal) => Math.max(...services.map((s) => workHours(s, wanted.div(countOf(services, s)))));

/** The price of every kind of machine, and of everything together. The rate at the top is that of the first. */
async function pricesFor(services: Service[], basis: Basis, queuedOf: Map<Service, Booking>, quantity: Prisma.Decimal | number) {
  const kinds = [...new Set(services)];
  const prices = await Promise.all(kinds.map((s) => priceFor(db, s, basis, basis === "ACRE" ? new Prisma.Decimal(quantity) : undefined)));
  const lines = kinds.map((s, i) => {
    const count = countOf(services, s);
    // Acres are shared between machines of one kind. Hours, weeks and months are paid for each.
    return { service: s.toLowerCase(), count, ...priceView(agreed(prices[i]!, queuedOf.get(s) ?? null), basis === "ACRE" ? quantity : new Prisma.Decimal(quantity).times(count)) };
  });
  return { ...lines[0]!, estimate: lines.reduce((sum, l) => sum.plus(l.estimate), new Prisma.Decimal(0)).toFixed(2), lines };
}

function checkFirstDay(from: string) {
  if (from <= today()) throw new ApiError(422, "PAST_DATE", "A hire can start tomorrow or later.");
  if (from > addDays(today(), DAYS_AHEAD)) throw new ApiError(422, "BAD_TIME", `Choose a day within ${DAYS_AHEAD} days.`);
}

/** Only the office names these. */
const forOffice = { crop: text(50).optional(), request_id: recordNumber.optional(), follow_up_id: recordNumber.optional() };
const place = { field_id: recordNumber, services: together, ...forOffice };
const start_at = z.iso.datetime({ offset: true }).transform((v) => new Date(v));
const bookBody = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("hour"), ...place, start_at, hours }),
  z.strictObject({ type: z.literal("acre"), ...place, start_at, acres }),
  z.strictObject({ type: z.literal("hire"), ...place, unit, from: day, to: day }),
]);
type Whose = (req: Request) => Promise<Prisma.FarmerGetPayload<{ include: { district: true } }>>;
/** Free times, hires and booking several machines at once. Farmers use it for themselves and the office for a farmer, by the same rules. */
export function chooseTimes(router: Router, whose: Whose, isOffice = false) {
  /** Which start times are free for some hours or acres, and which machines are taken at each. Never says who has them. */
  router.get("/times", async (req, res) => {
    const common = { field_id: recordNumber, service: listed, from: day.default(today), request_id: recordNumber.optional() };
    const q = z.discriminatedUnion("type", [
      z.object({ type: z.literal("hour"), hours, ...common }),
      z.object({ type: z.literal("acre"), acres: acres.optional(), ...common }),
    ]).parse(req.query);
    const farmer = await whose(req);
    const { queued, queuedOf, most } = await askedFor(farmer, q.field_id, q.service, isOffice ? q.request_id : undefined);
    const wanted = (q.type === "acre" && q.acres) || most;
    checkAcres(wanted, most);
    const length = q.type === "hour" ? q.hours : longest(q.service, wanted);
    const [first, last] = [today(), addDays(today(), DAYS_AHEAD)];
    const from = q.from < first ? first : q.from > last ? last : q.from;
    const [times, price, { acreDiscountFrom, acreDiscountPercent }] = await Promise.all([
      dayTimes(db, { services: q.service, hours: length, from, days: DAYS_LISTED, village: farmer.village, farmerId: farmer.id, queued }),
      pricesFor(q.service, q.type === "hour" ? "HOUR" : "ACRE", queuedOf, q.type === "hour" ? length : wanted),
      settings(db),
    ]);
    res.json({
      ...price,
      acres: wanted.toFixed(2),
      max_acres: most.toFixed(2),
      hours: length,
      max_hours: MAX_HOURS,
      discount: { from_acres: acreDiscountFrom.toFixed(2), percent: acreDiscountPercent },
      last_day: last,
      ...times,
      days: times.days.slice(0, DAYS_SHOWN).map((d) => ({ date: d.date, times: d.times.map(({ resources: _, hour: __, ...t }) => t) })),
      free_days: times.days.filter((d) => d.date <= last).map((d) => ({ date: d.date, hours: d.times.filter((t) => t.status === "free").map((t) => t.hour) })).filter((d) => d.hours.length),
    });
  });

  /** Whether machines are free for whole days, what they cost, and the days they are kept after the hire. */
  router.get("/hire", async (req, res) => {
    const q = z.object({ field_id: recordNumber, service: listed, unit, from: day, to: day, request_id: recordNumber.optional() }).parse(req.query);
    const farmer = await whose(req);
    const { queued, queuedOf } = await askedFor(farmer, q.field_id, q.service, isOffice ? q.request_id : undefined);
    checkFirstDay(q.from);
    const units = checkHire(q.unit, q.from, q.to);
    const look = Math.min(DAYS_TO_LOOK, hireDays(q.from, addDays(today(), DAYS_AHEAD)) - 1);
    const [found, price] = await Promise.all([
      hireAvailability(db, { services: q.service, from: q.from, to: q.to, look, village: farmer.village, farmerId: farmer.id, queued }),
      pricesFor(q.service, q.unit, queuedOf, units),
    ]);
    res.json({
      ...price, from: q.from, to: q.to, days: hireDays(q.from, q.to), units,
      status: found.status, free: found.free, machines: found.machines, next_from: found.next[0] ?? null, next_dates: found.next, travel_minutes: found.travel,
      start_at: found.start.toISOString(), end_at: found.end.toISOString(),
      ready_at: lastReady(found.holds).toISOString(),
      buffers: [...found.holds].map(([kind, h]) => ({ kind: kind.toLowerCase(), return_until: h.returnUntil.toISOString(), ready_at: h.readyAt.toISOString() })),
    });
  });
  /** The farmer, or the office for them, picks the time or the days. Every machine gets its own booking and operator. All are given at once, or nothing is saved. */
  router.post("/bookings", async (req, res) => {
    const b = bookBody.parse(req.body);
    if (!isOffice && (b.crop || b.request_id || b.follow_up_id)) throw new ApiError(422, "INVALID_INPUT", "Only the office can send a crop, request or follow-up.");
    const farmer = await whose(req);
    const { user } = currentAuth(req);
    const reply = await writeOnce(req, isOffice ? `farmers/${farmer.id}/bookings` : "me/bookings", b, 201, async (tx) => {
      const field = await tx.field.findFirst({ where: { id: b.field_id, farmerId: farmer.id } });
      if (!field) throw new ApiError(404, "NOT_FOUND", "Field not found.");
      const called = b.request_id ? await usableRequest(tx, b.request_id, farmer.id) : null;
      if (!isOffice && (await tx.booking.count({ where: { status: "SCHEDULED", endAt: { gt: new Date() }, field: { farmerId: farmer.id } } })) + b.services.length > MAX_BOOKED) {
        throw new ApiError(409, "TOO_MANY_BOOKINGS", `You can have ${MAX_BOOKED} booked machines. Please call us for more.`);
      }
      const found = await tx.booking.findMany({ where: { fieldId: field.id, service: { in: b.services }, status: "QUEUED" }, orderBy: { id: "asc" } });
      const locked: BookingRow[] = [];
      for (const { id } of [...waitingWork(found).queuedOf.values()].sort((x, y) => x.id - y.id)) locked.push(await lockBooking(tx, user, id));
      if (locked.some((q) => q.status !== "QUEUED")) throw new ApiError(409, "WRONG_STATUS", "This booking has just changed.");
      const { queued: waitingFirst, queuedOf } = waitingWork(locked);
      const queued = waitingFirst ?? placeOfRequest(called);

      await listOperators(tx);
      const all = await tx.resource.findMany({ where: { kind: { in: b.services.flatMap((s) => NEEDS[s]) } }, select: { id: true } });
      if (all.length) await lockResources(tx, all.map((r) => r.id));
      const asker = { services: b.services, village: farmer.village, farmerId: farmer.id, queued };

      /** The free machines and the time to hold them. */
      const pick = async () => {
        if (b.type === "hire") {
          checkFirstDay(b.from);
          const units = checkHire(b.unit, b.from, b.to);
          return { ...(await hireAvailability(tx, { ...asker, from: b.from, to: b.to })), units, date: b.from };
        }
        if (b.type === "acre") checkAcres(b.acres, mostAcres(found, field));
        if (b.type === "acre" && b.services.some((s) => b.acres.div(countOf(b.services, s)).lt("0.01"))) throw new ApiError(422, "BAD_ACRES", "This is too small to share between machines.");
        const date = localDay(b.start_at);
        if (date > addDays(today(), DAYS_AHEAD)) throw new ApiError(422, "BAD_TIME", `Choose a day within ${DAYS_AHEAD} days.`);
        const length = b.type === "hour" ? b.hours : longest(b.services, b.acres);
        const { days, travel_minutes: travel } = await dayTimes(tx, { ...asker, hours: length, from: date, days: 1 });
        const time = days[0]!.times.find((t) => t.start_at === b.start_at.toISOString());
        if (!time) throw new ApiError(422, "TIME_NOT_OFFERED", "Choose one of the times shown.");
        return { status: time.status, resources: time.resources, start: new Date(time.start_at), end: new Date(time.end_at), travel, date, units: undefined, holds: undefined };
      };
      const { status, resources, date, start, end, travel, holds, units } = await pick();
      if (status === "full") throw new ApiError(409, "TIME_TAKEN", "Someone has just taken this time. Choose another.");
      if (status === "kept") throw new ApiError(409, "TIME_KEPT", "This time is kept for farmers who asked earlier. Choose another.");

      const basis: Basis = b.type === "hire" ? b.unit : b.type === "hour" ? "HOUR" : "ACRE";
      const given = new Set<number>();
      const made: number[] = [];
      for (const [index, work] of b.services.entries()) {
        const isFirst = b.services.indexOf(work) === index;
        const waiting = isFirst ? queuedOf.get(work) : undefined; // only one of them answers what was asked before
        // A request this farmer sent earlier for the same work is answered by this booking.
        const asked = !isFirst || waiting || called ? null : await tx.request.findFirst({ where: { ...isOpen, fieldId: field.id, machine: work.toLowerCase() }, orderBy: { id: "asc" } });
        const request = asked && (await lockRequest(tx, asked.id));
        const answers = called ?? (request && (request.status === "NEW" || request.status === "CALLBACK") ? request : null);
        const { rate, discountPercent } = agreed(await priceFor(tx, work, basis, b.type === "acre" ? b.acres : undefined), queuedOf.get(work) ?? null);
        const acres = b.type === "acre" ? shareOf(b.acres, countOf(b.services, work), countOf(b.services.slice(0, index), work)) : null;
        const deal = { basis, rate, discountPercent, units: units ?? null, ...(b.crop && { crop: b.crop }), ...(acres && { acres: acres.equals(field.areaAcres) ? null : acres }) };
        const booking = waiting
          ? await tx.booking.update({ where: { id: waiting.id }, data: deal, include: bookingParts })
          : await queueBooking(tx, user.id, { field, service: work, ...deal, requestedDate: date, receivedAt: answers?.receivedAt ?? new Date(), requestId: answers?.id });
        if (answers) await tx.request.update({ where: { id: answers.id }, data: { status: "CONVERTED" } });

        // One of each, and never the same one twice. A machine whose service is late only goes out when no other is free.
        const chosen = NEEDS[work].map((kind) => {
          const free = resources.filter((r) => r.kind === kind && !given.has(r.id));
          return free.find((r) => r.service_hours_left === null || r.service_hours_left > 0) ?? free[0]!;
        });
        chosen.forEach((r) => given.add(r.id));
        await reserve(tx, booking, chosen, { start, end, travel, holds, units });
        await logBooking(tx, booking.id, user.id, "scheduled", `${chosen.map((r) => r.name).join(", ")}. Time chosen by the ${isOffice ? "office" : "farmer"}`);
        await notify(tx, "CONFIRMED", farmer.id, { bookingId: booking.id });
        made.push(booking.id);
      }
      const rows = await tx.booking.findMany({ where: { id: { in: made } }, include: bookingParts });
      const reaper = b.follow_up_id && rows.find((row) => row.service === "STRAW_REAPER");
      if (reaper) await linkFollowUp(tx, b.follow_up_id!, farmer.id, reaper.id);
      await linkReapers(tx, rows); // the office sees it at the harvest
      return { items: made.map((id) => bookingView(rows.find((row) => row.id === id)!)) };
    }, 30_000); // many small steps, and the database can be far away
    res.status(reply.status).json(reply.body);
  });
}

/** The office books for this farmer, such as someone on the phone. */
export const farmerRentalsRouter = newRouter({ mergeParams: true });
farmerRentalsRouter.use(requireRole(...OFFICE));
chooseTimes(farmerRentalsRouter, async (req) => {
  const farmer = await db.farmer.findUnique({ where: { id: recordId.parse(req.params.farmerId) }, include: { district: true } });
  if (!farmer) throw new ApiError(404, "NOT_FOUND", "Farmer not found.");
  return farmer;
}, true);
