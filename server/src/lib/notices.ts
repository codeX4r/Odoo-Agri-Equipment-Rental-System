import type { NoticeKind, Prisma } from "../generated/prisma/client.js";

type Tx = Prisma.TransactionClient;
type About = { bookingId: number } | { invoiceId: number };

/** The same for many bookings at once. */
export async function notifyAll(tx: Tx, notices: { kind: NoticeKind; farmerId: number; bookingId: number; wasAt?: Date | null }[]) {
  await tx.notice.deleteMany({ where: { bookingId: { in: notices.map((n) => n.bookingId) }, sentAt: null } });
  await tx.notice.createMany({ data: notices });
}
/** What nobody has shared yet is out of date as soon as something new happens to the same booking or bill. */
export const dropNotices = (tx: Tx, about: About) => tx.notice.deleteMany({ where: { ...about, sentAt: null } });
export async function notify(tx: Tx, kind: NoticeKind, farmerId: number, about: About, wasAt?: Date | null) {
  await dropNotices(tx, about);
  await tx.notice.create({ data: { kind, farmerId, ...about, wasAt } });
}
