import { together } from "../db.js";
import type { Prisma, ResourceKind, Service } from "../generated/prisma/client.js";
import { lastReady, type Holds } from "./hire.js";
import { dayStart, dayEnd, fromDate } from "./input.js";
import { drives, fits, slotsAround, workOf, type Work } from "./travel.js";

type Tx = Prisma.TransactionClient;
const DAY = 24 * 60 * 60_000;

/** What each service needs. Everything in the list is reserved together or not at all. */
export const NEEDS: Record<Service, ResourceKind[]> = {
  TRACTOR: ["TRACTOR", "OPERATOR"],
  ROTAVATOR: ["TRACTOR", "OPERATOR"],
  SEED_DRILL: ["TRACTOR", "SEED_DRILL", "OPERATOR"],
  HARVESTER: ["HARVESTER", "OPERATOR"],
  STRAW_REAPER: ["STRAW_REAPER", "OPERATOR"],
};

/** Machines with an engine, by the name the workshop uses. */
const ENGINES: Record<string, ResourceKind> = { tractor: "TRACTOR", harvester: "HARVESTER", "straw reaper": "STRAW_REAPER" };
export const typeName = (kind: ResourceKind) => {
  const words = kind.toLowerCase().replaceAll("_", " ");
  return words[0]!.toUpperCase() + words.slice(1);
};

/** A machine added in the workshop can be booked too, when its type is one we rent out. */
export async function listMachine(tx: Tx, code: string, type: string, meterHours: string) {
  const kind = ENGINES[type.trim().toLowerCase()];
  if (!kind || (await tx.equipment.findUnique({ where: { code } }))) return;
  await tx.equipment.create({ data: { code, meterHours, resource: { create: { kind } } } });
}

/** Every active operator can be booked, without setting anything up first. True when someone was added. */
export async function listOperators(tx: Tx) {
  const missing = await tx.user.findMany({ where: { role: "OPERATOR", active: true, resource: null }, select: { id: true } });
  if (missing.length) await tx.resource.createMany({ data: missing.map(({ id }) => ({ kind: "OPERATOR", operatorId: id })), skipDuplicates: true });
  return missing.length > 0;
}
/** The same as `checkResources`, with new operators in it. They are rare, so both are read together and only then read again. */
export async function checkWithOperators(tx: Tx, ...rest: CheckOptions) {
  const [added, found] = await together(tx, [() => listOperators(tx), () => checkResources(tx, ...rest)]);
  return added ? checkResources(tx, ...rest) : found;
}

type CheckOptions = Parameters<typeof checkResources> extends [Tx, ...infer Rest] ? Rest : never;
export type Busy = { from: Date; until: Date };
export type Reason = "booked" | "returning" | "maintenance" | "on_leave" | "in_repair" | "out_of_use" | "stopped";

/**
 * All resources of these kinds, each with the reason it cannot be used in this period, or null when it is free.
 * `except` is the booking being moved, whose own slots do not count. With `work`, the drive from the job before
 * and to the job after is worked out from the villages. Without it, only the reserved time counts.
 * `holds` are the days after a hire until each machine can go out again. The operator is free when the hire ends.
 */
export async function checkResources(tx: Tx, kinds: ResourceKind[], busy: Busy, except?: number, work?: Work, holds?: Holds) {
  return (await loadResources(tx, kinds, { from: busy.from, until: holds?.size ? lastReady(holds) : busy.until }))(busy, except, work, holds);
}

/** Reads everything about these resources in a period once, so many times inside it can be checked without asking the database again. */
export async function loadResources(tx: Tx, kinds: ResourceKind[], period: Busy) {
  const [resources, plans, repairs, d, saved] = await together(tx, [
    () => tx.resource.findMany({
      where: { kind: { in: kinds }, OR: [{ equipmentId: { not: null } }, { operator: { role: "OPERATOR" } }] },
      orderBy: { id: "asc" },
      include: {
        equipment: true,
        operator: {
          select: {
            name: true, active: true,
            leaves: { where: { status: "APPROVED", toDate: { gte: new Date(period.from.getTime() - 2 * DAY) } }, select: { fromDate: true, toDate: true } },
          },
        },
      },
    }),
    () => tx.servicePlan.findMany(),
    () => tx.maintenanceTicket.findMany({ where: { status: { not: "fixed" } }, orderBy: { id: "asc" }, select: { machine_code: true, ready_at: true } }),
    () => drives(tx),
    () => slotsAround(tx, { kind: { in: kinds } }, period.from, period.until),
  ]);
  // Everything is looked up by machine from here on, never searched for again.
  const slotsOf = Map.groupBy(saved.map((s) => ({ ...s, work: workOf(s, d) })), (s) => s.resourceId);
  const planOf = new Map(plans.map((p) => [p.machine_code, p]));
  const repairOf = Map.groupBy(repairs, (t) => t.machine_code);
  const known = resources.map((r) => {
    const code = r.equipment?.code ?? "";
    const plan = planOf.get(code);
    return {
      id: r.id, kind: r.kind, name: r.equipment?.code ?? r.operator?.name ?? "",
      fixed: r.equipment?.inUse === false ? ("out_of_use" as const) : r.operator?.active === false ? ("stopped" as const) : null,
      repair: repairOf.get(code)?.[0],
      leaves: r.operator?.leaves.map((l) => ({ from: dayStart(fromDate(l.fromDate)), until: dayEnd(fromDate(l.toDate)) })) ?? [],
      slots: slotsOf.get(r.id) ?? [],
      service_hours_left: plan ? Number(plan.next_service_hours.minus(plan.meter_hours)) : null,
    };
  });

  return (busy: Busy, except?: number, work?: Work, holds?: Holds) => known.map(({ fixed, repair, leaves, slots, ...r }) => {
    const hold = holds?.get(r.kind);
    const mine = work && hold ? { ...work, end: hold.readyAt, held: true } : work;
    const slot = slots.find((s) => s.bookingId !== except && (mine ? !fits(s.work, mine, d) : !s.released && s.busyFrom < busy.until && s.busyUntil > busy.from));
    const from = work?.start ?? busy.from;
    const afterHire = slot?.returnUntil && slot.booking.endAt && from >= slot.booking.endAt;
    const reason: Reason | null =
      fixed
      // A machine in the workshop can be booked for after the time the mechanic expects it back.
      ?? (repair && !(repair.ready_at && repair.ready_at <= busy.from) ? "in_repair"
      : leaves.some((l) => l.from < busy.until && l.until > busy.from) ? "on_leave"
      : slot ? (!afterHire ? "booked" : from < slot.returnUntil! ? "returning" : "maintenance")
      : null);
    return {
      ...r,
      reason,
      booking: slot && (reason === "booked" || reason === "returning" || reason === "maintenance")
        ? { id: slot.bookingId, farmer: slot.booking.field.farmer.name, busy_from: slot.busyFrom.toISOString(), busy_until: slot.busyUntil.toISOString() }
        : null,
    };
  });
}
export const resourceView = (r: Awaited<ReturnType<typeof checkResources>>[number]) => ({ ...r, kind: r.kind.toLowerCase() });
