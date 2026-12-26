import type { Prisma, ResourceKind, Service } from "../generated/prisma/client.js";
import { dayStart, dayEnd, fromDate } from "./input.js";

type Tx = Prisma.TransactionClient;

/** What each service needs. Everything in the list is reserved together or not at all. */
export const NEEDS: Record<Service, ResourceKind[]> = {
  ROTAVATOR: ["TRACTOR", "OPERATOR"],
  SEED_DRILL: ["TRACTOR", "SEED_DRILL", "OPERATOR"],
  HARVESTER: ["HARVESTER", "OPERATOR"],
  STRAW_REAPER: ["STRAW_REAPER", "OPERATOR"],
};
export const DEFAULT_TRAVEL_MINUTES = 30;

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

/** Every active operator can be booked, without setting anything up first. */
export async function listOperators(tx: Tx) {
  const missing = await tx.user.findMany({ where: { role: "OPERATOR", active: true, resource: null }, select: { id: true } });
  if (missing.length) await tx.resource.createMany({ data: missing.map(({ id }) => ({ kind: "OPERATOR", operatorId: id })), skipDuplicates: true });
}

export type Busy = { from: Date; until: Date };
export type Reason = "booked" | "on_leave" | "in_repair" | "out_of_use" | "stopped";

/**
 * All resources of these kinds, each with the reason it cannot be used in this period, or null when it is free.
 * `except` is the booking being moved, whose own slots do not count.
 */
export async function checkResources(tx: Tx, kinds: ResourceKind[], busy: Busy, except?: number) {
  const resources = await tx.resource.findMany({
    where: { kind: { in: kinds }, OR: [{ equipmentId: { not: null } }, { operator: { role: "OPERATOR" } }] },
    orderBy: { id: "asc" },
    include: {
      equipment: true,
      operator: {
        select: {
          name: true, active: true,
          leaves: { where: { status: "APPROVED" }, select: { fromDate: true, toDate: true } },
        },
      },
      slots: {
        where: { active: true, busyFrom: { lt: busy.until }, busyUntil: { gt: busy.from }, ...(except && { bookingId: { not: except } }) },
        orderBy: { busyFrom: "asc" },
        take: 1,
        include: { booking: { include: { field: { include: { farmer: { select: { name: true } } } } } } },
      },
    },
  });
  const codes = resources.flatMap((r) => r.equipment?.code ?? []);
  const repairs = await tx.maintenanceTicket.findMany({ where: { machine_code: { in: codes }, status: { not: "fixed" } } });

  return resources.map((r) => {
    const slot = r.slots[0];
    const repair = repairs.find((t) => t.machine_code === r.equipment?.code);
    const onLeave = r.operator?.leaves.some((l) => dayStart(fromDate(l.fromDate)) < busy.until && dayEnd(fromDate(l.toDate)) > busy.from);
    const reason: Reason | null =
      r.equipment?.inUse === false ? "out_of_use"
      : r.operator?.active === false ? "stopped"
      // A machine in the workshop can be booked for after the time the mechanic expects it back.
      : repair && !(repair.ready_at && repair.ready_at <= busy.from) ? "in_repair"
      : onLeave ? "on_leave"
      : slot ? "booked"
      : null;
    return {
      id: r.id,
      kind: r.kind,
      name: r.equipment?.code ?? r.operator?.name ?? "",
      reason,
      booking: reason === "booked" && slot
        ? { id: slot.bookingId, farmer: slot.booking.field.farmer.name, busy_from: slot.busyFrom.toISOString(), busy_until: slot.busyUntil.toISOString() }
        : null,
    };
  });
}
export const resourceView = (r: Awaited<ReturnType<typeof checkResources>>[number]) => ({ ...r, kind: r.kind.toLowerCase() });
