/** Rules shared by requests, groups, bookings and dispatch. */
import { z } from "zod";
import type { Basis, Booking, Prisma, Service } from "../generated/prisma/client.js";
import { toDate, today } from "./input.js";
import { notify } from "./notices.js";
import { bookingParts, type BookingRow } from "./work.js";

export const service = z.enum(["rotavator", "seed_drill", "harvester", "straw_reaper"]).transform((s) => s.toUpperCase() as Service);

type Tx = Prisma.TransactionClient;
export const logBooking = (tx: Tx, bookingId: number, userId: number, action: "queued" | "scheduled" | "requeued" | "cancelled" | "changed" | "swapped" | "stopped" | "continued", detail?: string) =>
  tx.bookingEvent.create({ data: { bookingId, userId, action, detail } });

/** The fair order: the time the request first came in, then the number. Moving a booking never changes it. */
const before = (b: Pick<Booking, "id" | "receivedAt" | "service">): Prisma.BookingWhereInput => ({
  status: "QUEUED",
  service: b.service,
  OR: [{ receivedAt: { lt: b.receivedAt } }, { receivedAt: b.receivedAt, id: { lt: b.id } }],
});
/** The people before this one, for a queue everyone can see. No names. */
export const aheadOf = (tx: Tx, b: Booking, take: number) =>
  tx.booking.findMany({ where: before(b), orderBy: [{ receivedAt: "asc" }, { id: "asc" }], take, select: { receivedAt: true, field: { select: { farmer: { select: { village: true } } } } } });
/** Place among everyone waiting for the same work. */
export const queuePlace = async (tx: Tx, b: Booking) => (b.status === "QUEUED" ? (await tx.booking.count({ where: before(b) })) + 1 : null);
/** People who asked earlier and wanted the work by this day. Serving someone before them needs a reason. */
export const waitingLonger = (tx: Tx, b: Booking, day: string) => tx.booking.count({ where: { ...before(b), requestedDate: { lte: toDate(day) } } });

type NewBooking = {
  field: { id: number; farmerId: number }; service: Service; basis: Basis; rate: Prisma.Decimal; requestedDate: string; receivedAt: Date;
  crop?: string | null | undefined; requestId?: number | null | undefined; groupId?: number | null | undefined;
  acres?: Prisma.Decimal | null; continuesId?: number; waitReason?: string;
};
/** Puts work in the queue and prepares the message for the farmer. */
export async function queueBooking(tx: Tx, userId: number, { field, requestedDate, ...rest }: NewBooking) {
  const booking = await tx.booking.create({ data: { ...rest, fieldId: field.id, requestedDate: toDate(requestedDate) }, include: bookingParts });
  await logBooking(tx, booking.id, userId, "queued");
  await notify(tx, "QUEUED", field.farmerId, { bookingId: booking.id });
  return booking;
}

/** What is left of a job that could not be finished. It keeps the price and the place in the queue. */
export async function continueBooking(tx: Tx, userId: number, b: BookingRow, reason: string, acres: Prisma.Decimal | null) {
  const next = await queueBooking(tx, userId, {
    field: b.field, service: b.service, basis: b.basis, rate: b.rate, receivedAt: b.receivedAt, requestedDate: today(),
    crop: b.crop, requestId: b.requestId, groupId: b.groupId, acres, continuesId: b.id, waitReason: reason,
  });
  await logBooking(tx, b.id, userId, "continued", `BK-${next.id}: ${reason}`);
  return next;
}
