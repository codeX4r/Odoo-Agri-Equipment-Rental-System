import { together } from "../db.js";
import { Prisma, type ResourceKind } from "../generated/prisma/client.js";

type Tx = Prisma.TransactionClient;
export const DEFAULT_TRAVEL_MINUTES = 30;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** One spelling per village, whatever the capitals or spaces. */
export const villageKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
export const travelTo = async (tx: Tx, village: string) =>
  (await tx.village.findUnique({ where: { key: villageKey(village) } }))?.travelMinutes ?? null;

/** Work at a place and a time. `travel` is the drive from the yard, one way. */
export type Work = {
  start: Date; end: Date; village: string; travel: number;
  /** The end is when the machine is ready again after a hire, so it leaves from the yard. */
  held?: boolean;
};

/** The minutes needed between two jobs: none in the same village, the saved drive between two villages, or back through the yard. */
export async function drives(tx: Tx) {
  const [villages, pairs] = await together(tx, [() => tx.village.findMany(), () => tx.villageDrive.findMany()]);
  const yard = new Map(villages.map((v) => [v.key, v.travelMinutes]));
  const direct = new Map(pairs.map((p) => [`${p.fromKey}|${p.toKey}`, p.minutes]));
  // The same few names are compared for every time shown.
  const keys = new Map<string, string>();
  const keyOf = (name: string) => {
    let key = keys.get(name);
    if (key === undefined) keys.set(name, (key = villageKey(name)));
    return key;
  };
  return {
    fromYard: (village: string) => yard.get(keyOf(village)) ?? DEFAULT_TRAVEL_MINUTES,
    /** `a` comes first. */
    between(a: Work, b: Work) {
      if (a.held) return b.travel;
      const [p, q] = [keyOf(a.village), keyOf(b.village)];
      if (p === q) return 0;
      const [x, y] = p < q ? [p, q] : [q, p];
      return Math.min(direct.get(`${x}|${y}`) ?? Infinity, a.travel + b.travel);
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
  const work = { start, end, village, travel: b.travelMinutes ?? d.fromYard(village) };
  return slot.readyAt ? { ...work, end: slot.readyAt > end ? slot.readyAt : end, held: true } : work;
}
/** All reserved time of these resources in a period and up to a day around it, for the drive. */
export const slotsAround = (tx: Tx, resources: { in: number[] } | { kind: { in: ResourceKind[] } }, from: Date, until: Date) =>
  tx.slot.findMany({
    where: { ...("in" in resources ? { resourceId: resources } : { resource: resources }), active: true, busyFrom: { lt: new Date(until.getTime() + DAY) }, busyUntil: { gt: new Date(from.getTime() - DAY) } },
    include: slotParts, orderBy: { busyFrom: "asc" },
  });

/** Can one machine do both, with enough time to drive from the first to the second? */
export function fits(a: Work, b: Work, d: Drives) {
  const [first, second] = a.start < b.start ? [a, b] : [b, a];
  return second.start.getTime() - first.end.getTime() >= d.between(first, second) * MINUTE;
}

/** Work that starts at `at`. `until` is when it ends, with any time to come back, because a hire lasts for weeks. */
export type Around = { resourceIds: number[]; at: Date; until: Date };
type Change = { id: number; tight: { busyFrom: Date; busyUntil: Date }; final: { busyFrom: Date; busyUntil: Date } };

/**
 * Sets the drive before and after these pieces of work, and of their neighbours.
 * Going straight to the next village shortens both. When work is moved away, the neighbours get their drive to the yard back.
 * `added` is a new booking, whose slot was saved as released so it could not clash before its neighbours made room.
 * Reads everything once and saves everything together, however many pieces of work there are.
 */
export async function fitTravel(tx: Tx, around: Around[], added?: number) {
  if (!around.length) return;
  const d = await drives(tx);
  const first = new Date(Math.min(...around.map((a) => a.at.getTime())));
  const last = new Date(Math.max(...around.map((a) => a.until.getTime())));
  const saved = await slotsAround(tx, { in: [...new Set(around.flatMap((a) => a.resourceIds))] }, first, last);
  const slots = saved.filter((s) => !s.released || s.bookingId === added).map((s) => ({ ...workOf(s, d), id: s.id, resourceId: s.resourceId, busyFrom: s.busyFrom, busyUntil: s.busyUntil, released: s.released }));
  slots.sort((a, b) => a.start.getTime() - b.start.getTime());
  const byResource = Map.groupBy(slots, (s) => s.resourceId);

  const changes = new Map<number, Change>();
  for (const { resourceIds, at, until } of around) {
    for (const resourceId of resourceIds) {
      const near = byResource.get(resourceId)?.filter((s) => s.busyFrom.getTime() < until.getTime() + DAY && s.busyUntil.getTime() > at.getTime() - DAY);
      if (near) fitOne(near, at, d, changes);
    }
  }
  const isNew = new Set(slots.filter((s) => s.released).map((s) => s.id));
  const before = new Map(slots.map((s) => [s.id, s]));
  const needed = [...changes.values()].filter(({ id, final }) => {
    const old = before.get(id)!;
    return isNew.has(id) || old.busyFrom.getTime() !== final.busyFrom.getTime() || old.busyUntil.getTime() !== final.busyUntil.getTime();
  });
  // First without any drive, so no step overlaps a neighbour on the way.
  if (needed.length > 1) await setTimes(tx, needed.map(({ id, tight }) => ({ id, ...tight })), false);
  if (needed.length) await setTimes(tx, needed.map(({ id, final }) => ({ id, ...final })), true);
}
const setTimes = (tx: Tx, rows: { id: number; busyFrom: Date; busyUntil: Date }[], inUse: boolean) =>
  tx.$executeRaw`UPDATE slots s SET busy_from = v.busy_from, busy_until = v.busy_until, released = s.released AND NOT ${inUse}::boolean
    FROM (VALUES ${Prisma.join(rows.map((r) => Prisma.sql`(${r.id}::int, ${r.busyFrom}::timestamptz, ${r.busyUntil}::timestamptz)`))}) AS v(id, busy_from, busy_until)
    WHERE s.id = v.id`;

/** `slots` are of one resource, in order. */
function fitOne(slots: (Work & { id: number; busyFrom: Date; busyUntil: Date })[], at: Date, d: Drives, changes: Map<number, Change>) {
  const before = slots.filter((s) => s.start < at).at(-1);
  const here = slots.find((s) => s.start.getTime() === at.getTime());
  const after = slots.find((s) => s.start > at);
  const chain = [before, here, after].filter((s) => s !== undefined);
  chain.forEach((s, i) => {
    const change = changes.get(s.id) ?? { id: s.id, tight: { busyFrom: s.busyFrom, busyUntil: s.busyUntil }, final: { busyFrom: s.busyFrom, busyUntil: s.busyUntil } };
    const [previous, next] = [chain[i - 1], chain[i + 1]];
    if (s !== before) {
      const drive = previous && s.start.getTime() - previous.end.getTime() < (previous.travel + s.travel) * MINUTE ? d.between(previous, s) : s.travel;
      change.tight.busyFrom = s.start;
      change.final.busyFrom = new Date(s.start.getTime() - drive * MINUTE);
    }
    if (s !== after) {
      const home = s.end.getTime() + (s.held ? 0 : s.travel) * MINUTE;
      const straight = next && next.start.getTime() - s.end.getTime() < (s.travel + next.travel) * MINUTE ? next.start.getTime() - d.between(s, next) * MINUTE : home;
      change.tight.busyUntil = s.end;
      change.final.busyUntil = new Date(Math.min(home, straight));
    }
    changes.set(s.id, change);
  });
}
