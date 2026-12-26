/** Rules shared by requests, groups, bookings and dispatch. */
import { z } from "zod";
import type { Basis, Booking, Prisma, Service } from "../generated/prisma/client.js";
import { toDate } from "./input.js";
import { notify } from "./notices.js";
import { bookingParts } from "./work.js";

export const service = z.enum(["rotavator", "seed_drill", "harvester", "straw_reaper"]).transform((s) => s.toUpperCase() as Service);

type Tx = Prisma.TransactionClient;
export const logBooking = (tx: Tx, bookingId: number, userId: number, action: "queued" | "scheduled" | "requeued" | "cancelled" | "changed" | "swapped", detail?: string) =>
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
  crop?: string | undefined; requestId?: number | undefined; groupId?: number | undefined;
};
/** Puts work in the queue and prepares the message for the farmer. */
export async function queueBooking(tx: Tx, userId: number, { field, requestedDate, ...rest }: NewBooking) {
  const booking = await tx.booking.create({ data: { ...rest, fieldId: field.id, requestedDate: toDate(requestedDate) }, include: bookingParts });
  await logBooking(tx, booking.id, userId, "queued");
  await notify(tx, "QUEUED", field.farmerId, { bookingId: booking.id });
  return booking;
}
