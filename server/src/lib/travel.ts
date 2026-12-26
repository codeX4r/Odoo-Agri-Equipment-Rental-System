import type { Prisma } from "../generated/prisma/client.js";

type Tx = Prisma.TransactionClient;
export const DEFAULT_TRAVEL_MINUTES = 30;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** One spelling per village, whatever the capitals or spaces. */
export const villageKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
export const travelTo = async (tx: Tx, village: string) =>
  (await tx.village.findUnique({ where: { key: villageKey(village) } }))?.travelMinutes ?? null;

/** Work at a place and a time. `travel` is the drive from the yard, one way. */
export type Work = { start: Date; end: Date; village: string; travel: number };

/** The minutes needed between two jobs: none in the same village, the saved drive between two villages, or back through the yard. */
export async function drives(tx: Tx) {
  const [villages, pairs] = [await tx.village.findMany(), await tx.villageDrive.findMany()];
  const yard = new Map(villages.map((v) => [v.key, v.travelMinutes]));
  const direct = new Map(pairs.map((p) => [`${p.fromKey}|${p.toKey}`, p.minutes]));
  return {
    fromYard: (village: string) => yard.get(villageKey(village)) ?? DEFAULT_TRAVEL_MINUTES,
    between(a: Work, b: Work) {
      const [x, y] = [villageKey(a.village), villageKey(b.village)].sort() as [string, string];
      return x === y ? 0 : Math.min(direct.get(`${x}|${y}`) ?? Infinity, a.travel + b.travel);
    },
  };
}
export type Drives = Awaited<ReturnType<typeof drives>>;

const slotParts = { booking: { include: { field: { include: { farmer: { select: { name: true, village: true } } } } } } } satisfies Prisma.SlotInclude;
export type BusySlot = Prisma.SlotGetPayload<{ include: typeof slotParts }>;

/** The time of the work itself, without the drive. A machine that joined later is only busy from then. */
export function workOf(slot: BusySlot, d: Drives): Work {
  const { booking: b } = slot;
  const start = new Date(Math.max((b.startAt ?? slot.busyFrom).getTime(), slot.busyFrom.getTime()));
  let end = new Date(Math.min((b.endAt ?? slot.busyUntil).getTime(), slot.busyUntil.getTime()));
  // Work that runs late keeps its machine for the rest of the day.
  if (b.status === "IN_PROGRESS" && end.getTime() < Date.now()) end = new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}T23:59:59+05:30`);
  const { village } = b.field.farmer;
  return { start, end, village, travel: b.travelMinutes ?? d.fromYard(village) };
}
/** All reserved time of these resources around a moment. No drive or job is longer than a day. */
export const slotsAround = (tx: Tx, resources: Prisma.IntFilter, from: Date, until: Date) =>
  tx.slot.findMany({
    where: { resourceId: resources, active: true, busyFrom: { lt: new Date(until.getTime() + DAY) }, busyUntil: { gt: new Date(from.getTime() - DAY) } },
    include: slotParts, orderBy: { busyFrom: "asc" },
  });

/** Can one machine do both, with enough time to drive from the first to the second? */
export function fits(a: Work, b: Work, d: Drives) {
  const [first, second] = a.start < b.start ? [a, b] : [b, a];
  return second.start.getTime() - first.end.getTime() >= d.between(first, second) * MINUTE;
}

/**
 * Sets the drive before and after the work of a resource that starts at `at`, and of its neighbours.
 * Going straight to the next village shortens both. When work is moved away, the neighbours get their drive to the yard back.
 * `added` is a new booking, whose slot was saved as released so it could not clash before its neighbours made room.
 */
export async function fitTravel(tx: Tx, resourceId: number, at: Date, added?: number) {
  const d = await drives(tx);
  const slots = (await slotsAround(tx, { equals: resourceId }, at, at)).filter((s) => !s.released || s.bookingId === added).map((s) => ({ id: s.id, ...workOf(s, d) })).sort((a, b) => a.start.getTime() - b.start.getTime());
  const before = slots.filter((s) => s.start < at).at(-1);
  const here = slots.find((s) => s.start.getTime() === at.getTime());
  const after = slots.find((s) => s.start > at);
  const chain = [before, here, after].filter((s) => s !== undefined);
  const changes = chain.map((s, i) => {
    const change: { id: number; tight: { busyFrom?: Date; busyUntil?: Date }; final: { busyFrom?: Date; busyUntil?: Date } } = { id: s.id, tight: {}, final: {} };
    const [previous, next] = [chain[i - 1], chain[i + 1]];
    if (s !== before) {
      const drive = previous && s.start.getTime() - previous.end.getTime() < (previous.travel + s.travel) * MINUTE ? d.between(previous, s) : s.travel;
      change.tight.busyFrom = s.start;
      change.final.busyFrom = new Date(s.start.getTime() - drive * MINUTE);
    }
    if (s !== after) {
      const home = s.end.getTime() + s.travel * MINUTE;
      const straight = next && next.start.getTime() - s.end.getTime() < (s.travel + next.travel) * MINUTE ? next.start.getTime() - d.between(s, next) * MINUTE : home;
      change.tight.busyUntil = s.end;
      change.final.busyUntil = new Date(Math.min(home, straight));
    }
    return change;
  });
  // First without any drive, so no step overlaps a neighbour on the way.
  for (const c of changes) await tx.slot.update({ where: { id: c.id }, data: c.tight });
  for (const c of changes) await tx.slot.update({ where: { id: c.id }, data: { ...c.final, released: false } });
}
