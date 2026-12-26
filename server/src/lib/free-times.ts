import { together } from "../db.js";
import type { Booking, Prisma, ResourceKind, Service } from "../generated/prisma/client.js";
import { FIRST_HOUR, LAST_HOUR, buffersFor, hireDays, hireTimes, isHire, lastReady } from "./hire.js";
import { addDays, dayStart, fromDate, toDate } from "./input.js";
import { NEEDS, loadResources, type Reason } from "./machines.js";
import { DEFAULT_TRAVEL_MINUTES, travelTo } from "./travel.js";

const HOUR = 60 * 60_000;
export const MAX_HOURS = LAST_HOUR - FIRST_HOUR;
/** The office and the operator need this long before work booked online starts. */
const NOTICE = 2 * HOUR;
/** How many later first days are offered when a hire is not free. */
const NEXT_SHOWN = 4;
/** Planning speeds, to be confirmed by Dharti. They only decide how long a machine is held. The bill uses the real hours and acres. */
const ACRES_PER_HOUR: Record<Service, number> = { TRACTOR: 1, ROTAVATOR: 1, SEED_DRILL: 1, HARVESTER: 2, STRAW_REAPER: 1 };
export const workHours = (service: Service, acres: Prisma.Decimal) => Math.max(1, Math.ceil(acres.toNumber() / ACRES_PER_HOUR[service]));

/** What these machines need together, such as two tractors and two operators for two rotavators. */
function needsOf(services: Service[]) {
  const needs = new Map<ResourceKind, number>();
  for (const kind of services.flatMap((s) => NEEDS[s])) needs.set(kind, (needs.get(kind) ?? 0) + 1);
  const kinds = [...needs.keys()];
  return {
    kinds,
    count(resources: { kind: ResourceKind }[]) {
      const have = (kind: ResourceKind) => resources.filter((r) => r.kind === kind).length;
      return {
        /** How often everything asked for could be given. */
        free: Math.min(...kinds.map((kind) => Math.floor(have(kind) / needs.get(kind)!))),
        /** Single machines with an operator, now and after this booking. */
        sets: Math.min(...kinds.map(have)),
        left: Math.max(0, Math.min(...kinds.map((kind) => have(kind) - needs.get(kind)!))),
      };
    },
  };
}

type Asker = {
  /** Everything wanted at the same time. The same service twice is two machines. */
  services: Service[]; village: string; farmerId: number;
  /** This farmer's own work in the queue, which keeps its place while a time is chosen. */
  queued: Pick<Booking, "id" | "receivedAt"> | null;
};
type Status = "free" | "kept" | "full";

/** Farmers who asked before this one for the same work, and wanted it by this day. */
const askedEarlier = (tx: Prisma.TransactionClient, { services, farmerId, queued }: Asker, by: string) =>
  tx.booking.findMany({
    where: {
      status: "QUEUED", service: { in: services }, requestedDate: { lte: toDate(by) }, field: { farmerId: { not: farmerId } },
      ...(queued && { OR: [{ receivedAt: { lt: queued.receivedAt } }, { receivedAt: queued.receivedAt, id: { lt: queued.id } }] }),
    },
    select: { requestedDate: true, basis: true },
  });
/** How many of these wanted the work by a day. Sorted once, so asking for every day stays fast in a long queue. */
function countUntil(waiting: { requestedDate: Date }[]) {
  const days = waiting.map((w) => fromDate(w.requestedDate)).sort();
  return (date: string) => {
    let [low, high] = [0, days.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (days[middle]! <= date) low = middle + 1;
      else high = middle;
    }
    return low;
  };
}
const byKind = (a: { name: string; kind: string }, b: { name: string; kind: string }) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name);

/**
 * Every hour a farmer can start on these days, by the same rules the office uses: repairs, leave, bookings and the drive.
 * `free` counts how often everything asked for is there, such as a tractor with a drill and an operator.
 * A time is `kept` when taking it would leave no room that day for the farmers who asked earlier, so nobody jumps the queue online.
 */
export async function dayTimes(tx: Prisma.TransactionClient, { hours, from, days, ...asker }: Asker & { hours: number; from: string; days: number }) {
  const { village } = asker;
  const needs = needsOf(asker.services);
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const period = { from: dayStart(dates[0]!), until: new Date(dayStart(dates.at(-1)!).getTime() + 24 * HOUR) };
  const [check, saved, waiting] = await together(tx, [
    () => loadResources(tx, needs.kinds, period),
    () => travelTo(tx, village),
    () => askedEarlier(tx, asker, dates.at(-1)!),
  ]);
  const wantedBy = countUntil(waiting);
  const travel = saved ?? DEFAULT_TRAVEL_MINUTES;
  const soonest = Date.now() + NOTICE;
  const machines = new Map<string, string>();

  const starts = Array.from({ length: Math.max(0, MAX_HOURS - hours + 1) }, (_, i) => FIRST_HOUR + i);
  const result = dates.map((date) => {
    const times = starts.map((hour) => {
      const start = new Date(dayStart(date).getTime() + hour * HOUR);
      const end = new Date(start.getTime() + hours * HOUR);
      const busy = { from: new Date(start.getTime() - travel * 60_000), until: new Date(end.getTime() + travel * 60_000) };
      const all = start.getTime() < soonest ? [] : check(busy, undefined, { start, end, village, travel });
      const resources = all.filter((r) => !r.reason);
      const taken = all.flatMap(({ kind, name, reason }) => {
        if (kind === "OPERATOR" || reason === "out_of_use") return [];
        machines.set(name, kind.toLowerCase());
        return reason ? [{ name, reason: reason satisfies Reason }] : [];
      });
      const { free, sets, left } = needs.count(resources);
      return { hour, sets, left, start_at: start.toISOString(), end_at: end.toISOString(), past: start.getTime() < soonest, free, taken, resources };
    });
    // The day in pieces of this length shows how many farmers could still be served on it.
    const pieces = times.filter((_, i) => i % hours === 0);
    const before = wantedBy(date);
    const roomAfter = (hour: number) => pieces.reduce((sum, p) => sum + (Math.abs(p.hour - hour) < hours ? p.left : p.sets), 0);
    return {
      date,
      times: times.filter((t) => !t.past).map(({ past: _, sets: __, left: ___, ...t }) => {
        const status: Status = t.free === 0 ? "full" : before > 0 && roomAfter(t.hour) < before ? "kept" : "free";
        return { ...t, status };
      }),
    };
  });
  return { travel_minutes: travel, machines: [...machines].map(([name, kind]) => ({ name, kind })).sort(byKind), days: result };
}

/**
 * Whether machines and an operator are free for every day of a hire, and for the machines also the days to come back and be checked.
 * With `look`, also the first later days from which a hire of the same length is free.
 */
export async function hireAvailability(tx: Prisma.TransactionClient, { from, to, look = 0, ...asker }: Asker & { from: string; to: string; look?: number }) {
  const { village } = asker;
  const needs = needsOf(asker.services);
  const length = hireDays(from, to);
  const [buffers, saved, waiting] = await together(tx, [
    () => buffersFor(tx, needs.kinds),
    () => travelTo(tx, village),
    () => askedEarlier(tx, asker, addDays(from, look + length - 1)),
  ]);
  const times = (first: string) => hireTimes(first, addDays(first, length - 1), buffers);
  const travel = saved ?? DEFAULT_TRAVEL_MINUTES;
  const drive = travel * 60_000;
  const check = await loadResources(tx, needs.kinds, { from: new Date(times(from).start.getTime() - drive), until: lastReady(times(addDays(from, look)).holds) });
  const hiresBy = countUntil(waiting.filter((w) => isHire(w.basis)));
  const shortBy = countUntil(waiting.filter((w) => !isHire(w.basis)));

  const at = (first: string) => {
    const { start, end, holds } = times(first);
    const all = check({ from: new Date(start.getTime() - drive), until: new Date(end.getTime() + drive) }, undefined, { start, end, village, travel }, holds);
    const resources = all.filter((r) => !r.reason);
    const { free, left } = needs.count(resources);
    // Every earlier hire needs its own machines. All shorter work together needs at least one set to stay.
    const by = addDays(first, length - 1);
    const keep = hiresBy(by) + (shortBy(by) ? 1 : 0);
    const status: Status = free === 0 ? "full" : left < keep ? "kept" : "free";
    return { start, end, holds, all, resources, free, status };
  };
  const now = at(from);
  const next: string[] = [];
  for (let i = 1; now.status !== "free" && next.length < NEXT_SHOWN && i <= look; i++) if (at(addDays(from, i)).status === "free") next.push(addDays(from, i));
  return {
    ...now, travel, next,
    machines: now.all.filter((r) => r.kind !== "OPERATOR" && r.reason !== "out_of_use").map((r) => ({ name: r.name, kind: r.kind.toLowerCase(), reason: r.reason, busy_until: r.booking?.busy_until ?? null })).sort(byKind),
  };
}
