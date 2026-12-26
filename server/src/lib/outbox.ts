import { db } from "../db.js";
import { env } from "../env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { queuePlaces } from "./bookings.js";
import { noticeText } from "./hindi.js";
import { invoiceParts, invoiceView } from "./invoices.js";
import { sign } from "./signature.js";
import { bookingParts, bookingView } from "./work.js";

export const noticeParts = {
  farmer: { select: { id: true, name: true, phone: true } },
  booking: { include: bookingParts },
  invoice: { include: invoiceParts },
  sentBy: { select: { name: true } },
} satisfies Prisma.NoticeInclude;

/** One message as the office sees it and as it is sent. */
type NoticeRow = Prisma.NoticeGetPayload<{ include: typeof noticeParts }>;
/** Many messages, with the place in the queue read once for all of them. */
export async function noticeViews(rows: NoticeRow[]) {
  const places = await queuePlaces(db, rows.flatMap((n) => n.booking ?? []));
  return rows.map((n) => noticeView(n, places.get(n.booking?.id ?? 0)?.place ?? null));
}
function noticeView(n: NoticeRow, place: number | null) {
  const booking = n.booking && bookingView(n.booking);
  const invoice = n.invoice && invoiceView(n.invoice);
  const wasAt = n.wasAt?.toISOString() ?? null;
  return {
    id: n.id, kind: n.kind.toLowerCase(), farmer: n.farmer, booking, queue_place: place, invoice, was_at: wasAt,
    text: noticeText(n.kind, { farmer: n.farmer.name, booking, place, invoice, wasAt }),
    created_at: n.createdAt.toISOString(), sent_at: n.sentAt?.toISOString() ?? null, sent_by: n.sentBy?.name ?? null, attempts: n.attempts,
  };
}

/** Marks a message as sent. A shared reminder also counts as reminded, so the next one waits a week. */
export async function markSent(tx: Prisma.TransactionClient, id: number, userId: number | null) {
  const { count } = await tx.notice.updateMany({ where: { id, sentAt: null }, data: { sentAt: new Date(), sentById: userId } });
  const notice = await tx.notice.findUnique({ where: { id } });
  if (count && notice?.kind === "REMINDER") await tx.invoice.update({ where: { id: notice.invoiceId! }, data: { remindedAt: new Date() } });
  return { count, notice };
}

const SETTLE_MS = 2 * 60 * 1000; // the manager may still change the booking
const MAX_TRIES = 5; // then it stays in the list for the office
/**
 * Hands waiting messages to the SMS or WhatsApp service in MESSAGE_URL. Its answer 2xx means it accepted the message.
 * The id is the same on every try, so the service can ignore a repeat.
 */
export async function sendWaiting(): Promise<number> {
  if (!env.MESSAGE_URL || !env.MESSAGE_SECRET) return 0;
  const now = Date.now();
  const rows = await db.notice.findMany({
    where: { sentAt: null, attempts: { lt: MAX_TRIES }, createdAt: { lt: new Date(now - SETTLE_MS) }, OR: [{ triedAt: null }, { triedAt: { lt: new Date(now - 10 * 60 * 1000) } }] },
    include: noticeParts, orderBy: { id: "asc" }, take: 50,
  });
  let sent = 0;
  for (const row of rows) {
    // Two servers cannot take the same message.
    const { count } = await db.notice.updateMany({ where: { id: row.id, sentAt: null, attempts: row.attempts }, data: { attempts: { increment: 1 }, triedAt: new Date() } });
    if (!count) continue;
    const { text, kind } = (await noticeViews([row]))[0]!; // read now, because sending takes time and the queue moves
    const body = JSON.stringify({ id: `notice-${row.id}`, to: `+91${row.farmer.phone}`, kind, text });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const res = await fetch(env.MESSAGE_URL, {
      method: "POST", body, redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "Content-Type": "application/json", "X-Timestamp": timestamp, "X-Signature": sign(env.MESSAGE_SECRET, timestamp, body) },
    }).catch((err: unknown) => console.error("The message service is not reachable", err instanceof Error ? err.message : ""));
    await res?.body?.cancel();
    if (!res?.ok) {
      if (res) console.error("The message service refused a message", res.status);
      continue;
    }
    await db.$transaction((tx) => markSent(tx, row.id, null));
    sent++;
  }
  return sent;
}
