import type { Basis, MachineBuffer, Prisma, ResourceKind, Service } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";
import { addDays, dayStart, fromDate, toDate } from "./input.js";
import { NEEDS } from "./machines.js";

/** Field work in daylight, in India. */
export const FIRST_HOUR = 6;
export const LAST_HOUR = 18;
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
export const MAX_HIRE_DAYS = 92;

/** A hire is paid by whole weeks or months. Other work is paid by the hour or the acre. */
export const isHire = (basis: Basis) => basis === "WEEK" || basis === "MONTH";
export const hireDays = (from: string, to: string) => (toDate(to).getTime() - toDate(from).getTime()) / DAY + 1;

/** The same day some months later. 31 January becomes the last day of February. */
function addMonths(date: string, count: number) {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return fromDate(new Date(Date.UTC(year, month - 1 + count, Math.min(day, last))));
}
/** A part of a week or month counts as a whole one: 8 days are 2 weeks. A month runs to the day before the same date. */
export function hireUnits(basis: Basis, from: string, to: string) {
  if (basis === "WEEK") return Math.ceil(hireDays(from, to) / 7);
  let months = 1;
  while (to >= addMonths(from, months)) months++;
  return months;
}

/** After a hire a machine comes back until `returnUntil` and is checked until `readyAt`. */
export type Hold = { returnUntil: Date; readyAt: Date };
export type Holds = ReadonlyMap<ResourceKind, Hold>;
export const lastReady = (holds: Holds) => new Date(Math.max(...[...holds.values()].map((h) => h.readyAt.getTime())));

export const buffersFor = (tx: Prisma.TransactionClient, kinds: ResourceKind[]) => tx.machineBuffer.findMany({ where: { kind: { in: kinds } } });
/** The whole days after the last day, for each kind of machine. The operator has none. */
export const holdsAfter = (lastDay: string, buffers: MachineBuffer[]): Holds =>
  new Map(buffers.map(({ kind, returnDays, maintenanceDays }) => {
    const returnUntil = dayStart(addDays(lastDay, 1 + returnDays));
    return [kind, { returnUntil, readyAt: new Date(returnUntil.getTime() + maintenanceDays * DAY) }];
  }));
export const hireTimes = (from: string, to: string, buffers: MachineBuffer[]) => ({
  start: new Date(dayStart(from).getTime() + FIRST_HOUR * HOUR),
  end: new Date(dayStart(to).getTime() + LAST_HOUR * HOUR),
  holds: holdsAfter(to, buffers),
});

/** Checks the days of a hire and counts the weeks or months to pay. */
export function checkHire(basis: Basis, from: string, to: string) {
  if (to < from) throw new ApiError(422, "BAD_PERIOD", "The last day cannot be before the first day.");
  if (hireDays(from, to) > MAX_HIRE_DAYS) throw new ApiError(422, "PERIOD_TOO_LONG", `A machine can be hired for up to ${MAX_HIRE_DAYS} days.`, { max_days: MAX_HIRE_DAYS });
  return hireUnits(basis, from, to);
}
/** The times of a hire and how long its machines are kept. */
export async function hirePlan(tx: Prisma.TransactionClient, service: Service, basis: Basis, from: string, to: string) {
  const units = checkHire(basis, from, to);
  return { ...hireTimes(from, to, await buffersFor(tx, NEEDS[service])), units };
}
