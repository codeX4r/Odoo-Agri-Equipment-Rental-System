/** Rules shared by requests, groups, bookings and dispatch. */
import { z } from "zod";
import { Prisma, type Basis, type Booking, type ResourceKind, type Service } from "../generated/prisma/client.js";
import { linkReapers } from "./follow-ups.js";
import { lastReady, type Holds } from "./hire.js";
import { toDate, today } from "./input.js";
import { notify, notifyAll } from "./notices.js";
import { fitTravel } from "./travel.js";
import { bookingParts, type BookingRow } from "./work.js";

export const service = z.enum(["tractor", "rotavator", "seed_drill", "harvester", "straw_reaper"]).transform((s) => s.toUpperCase() as Service);

type Tx = Prisma.TransactionClient;
export const logBooking = (tx: Tx, bookingId: number, userId: number, action: "queued" | "scheduled" | "requeued" | "cancelled" | "changed" | "swapped" | "stopped" | "continued", detail?: string) =>
  tx.bookingEvent.create({ data: { bookingId, userId, action, detail } });

/** The fair order: the time the request first came in, then the number. Moving a booking never changes it. */
const before = (b: Pick<Booking, "id" | "receivedAt" | "service">): Prisma.BookingWhereInput => ({
  status: "QUEUED",
  service: b.service,
  OR: [{ receivedAt: { lt: b.receivedAt } }, { receivedAt: b.receivedAt, id: { lt: b.id } }],
});
/** Place among everyone waiting for the same work. */
export const queuePlace = async (tx: Tx, b: Booking) => (b.status === "QUEUED" ? (await tx.booking.count({ where: before(b) })) + 1 : null);
/** The place of many bookings at once, each with the first people before it. */
export async function queuePlaces(tx: Tx, bookings: Pick<Booking, "id" | "service" | "status" | "receivedAt">[], take = 0) {
  const places = new Map<number, { place: number; ahead: { village: string; received_at: string }[] }>();
  const waiting = bookings.filter((b) => b.status === "QUEUED");
  if (!waiting.length) return places;
  const queue = await tx.booking.findMany({
    where: { status: "QUEUED", service: { in: [...new Set(waiting.map((b) => b.service))] }, receivedAt: { lte: new Date(Math.max(...waiting.map((b) => b.receivedAt.getTime()))) } },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    select: { id: true, service: true, receivedAt: true, field: { select: { farmer: { select: { village: true } } } } },
  });
  const wanted = new Set(waiting.map((b) => b.id));
  for (const line of Map.groupBy(queue, (b) => b.service).values()) {
    const first = line.slice(0, take).map((b) => ({ village: b.field.farmer.village, received_at: b.receivedAt.toISOString() }));
    line.forEach((b, i) => wanted.has(b.id) && places.set(b.id, { place: i + 1, ahead: first.slice(0, i) }));
  }
  return places;
}
/** People who asked earlier and wanted the work by this day. Serving someone before them needs a reason. */
export const waitingLonger = (tx: Tx, b: Booking, day: string) => tx.booking.count({ where: { ...before(b), requestedDate: { lte: toDate(day) } } });

type NewBooking = {
  field: { id: number; farmerId: number }; service: Service; basis: Basis; rate: Prisma.Decimal; requestedDate: string; receivedAt: Date;
  crop?: string | null | undefined; requestId?: number | null | undefined; groupId?: number | null | undefined;
  acres?: Prisma.Decimal | null; units?: number | null; discountPercent?: number; continuesId?: number; waitReason?: string;
};
/** Puts work in the queue and prepares the message for the farmer. */
export async function queueBooking(tx: Tx, userId: number, { field, requestedDate, ...rest }: NewBooking) {
  const booking = await tx.booking.create({ data: { ...rest, fieldId: field.id, requestedDate: toDate(requestedDate) }, include: bookingParts });
  await logBooking(tx, booking.id, userId, "queued");
  await notify(tx, "QUEUED", field.farmerId, { bookingId: booking.id });
  return booking;
}

/** New work of many families, saved together. Their fields are all different. */
export async function queueBookings(tx: Tx, userId: number, bookings: NewBooking[]) {
  const farmerOf = new Map(bookings.map((b) => [b.field.id, b.field.farmerId]));
  const saved = await tx.booking.createManyAndReturn({
    data: bookings.map(({ field, requestedDate, ...rest }) => ({ ...rest, fieldId: field.id, requestedDate: toDate(requestedDate) })), select: { id: true, fieldId: true, service: true },
  });
  await linkReapers(tx, saved);
  await tx.bookingEvent.createMany({ data: saved.map((b) => ({ bookingId: b.id, userId, action: "queued" })) });
  await notifyAll(tx, saved.map((b) => ({ kind: "QUEUED", farmerId: farmerOf.get(b.fieldId)!, bookingId: b.id })));
}

/** Every booking takes these locks in the same order, so what was checked as free stays free until we save. */
export async function lockResources(tx: Tx, ids: number[]) {
  const inOrder = Prisma.join([...new Set(ids)].sort((a, b) => a - b));
  await tx.$queryRaw`SELECT id FROM resources WHERE id IN (${inOrder}) ORDER BY id FOR UPDATE`;
  await tx.$queryRaw`SELECT u.id FROM users u JOIN resources r ON r.operator_id = u.id WHERE r.id IN (${inOrder}) ORDER BY u.id FOR UPDATE OF u`;
}

/** A time for work. `holds` is only set for a hire: the days to bring each machine back and check it. */
export type Plan = { start: Date; end: Date; travel: number; holds?: Holds | undefined; units?: number | undefined };
const lastBusy = (b: BookingRow) => new Date(Math.max(...b.slots.map((s) => s.busyUntil.getTime())));
/** The machines and operator of a booking, for the work next to it. */
export const placeOf = (b: BookingRow) => (b.startAt && b.slots.length ? [{ resourceIds: b.slots.map((s) => s.resourceId), at: b.startAt, until: lastBusy(b) }] : []);
/** Holds these resources for the booking and lets go of the ones it had. Lock and check them first. */
export async function reserve(tx: Tx, booking: BookingRow, resources: { id: number; kind: ResourceKind }[], { start, end, travel, holds, units }: Plan) {
  const { id } = booking;
  await tx.slot.updateMany({ where: { bookingId: id, active: true }, data: { active: false } });
  await fitTravel(tx, placeOf(booking)); // the work next to the old time
  await tx.booking.update({ where: { id }, data: { status: "SCHEDULED", startAt: start, endAt: end, travelMinutes: travel, waitReason: null, units } });
  await tx.slot.createMany({ data: resources.map((r) => ({ bookingId: id, resourceId: r.id, busyFrom: start, busyUntil: end, released: true, ...holds?.get(r.kind) })) });
  await fitTravel(tx, [{ resourceIds: resources.map((r) => r.id), at: start, until: holds?.size ? lastReady(holds) : end }], id);
}

/** What is left of a job that could not be finished. It keeps the price and the place in the queue. */
export async function continueBooking(tx: Tx, userId: number, b: BookingRow, reason: string, acres: Prisma.Decimal | null) {
  const next = await queueBooking(tx, userId, {
    field: b.field, service: b.service, basis: b.basis, rate: b.rate, receivedAt: b.receivedAt, requestedDate: today(),
    crop: b.crop, requestId: b.requestId, groupId: b.groupId, acres, units: b.units, discountPercent: b.discountPercent, continuesId: b.id, waitReason: reason,
  });
  await logBooking(tx, b.id, userId, "continued", `BK-${next.id}: ${reason}`);
  return next;
}
