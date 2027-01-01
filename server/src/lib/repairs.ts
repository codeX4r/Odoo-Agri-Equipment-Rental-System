import type { Prisma } from "../generated/prisma/client.js";

import { ApiError } from "./errors.js";

export async function lockRepair(tx: Prisma.TransactionClient, id: number, mechanic: number) {
  await tx.$queryRaw`SELECT id FROM maintenance_tickets WHERE id = ${id} FOR UPDATE`;
  const ticket = await tx.maintenanceTicket.findFirst({
    where: { id, assigned_to_id: mechanic }, include: { _count: { select: { events: true } } },
  });
  if (!ticket) throw new ApiError(404, "NOT_FOUND", "Repair is no longer assigned to you.");
  return JSON.stringify([ticket.id, ticket.assigned_at, ticket.status, ticket._count.events]);
}

export function checkRepair(expected: string | undefined, current: string) {
  if (expected !== current || JSON.parse(current)[2] === "fixed")
    throw new ApiError(409, "STALE_VERSION", "Ticket changed. Review its assignment and history.");
}

export const repairRoute = (id: number) => "mechanic/tickets/" + id + "/photos";

/** What a mechanic needs to find a broken machine. */
export const repairParts = {
  plan: { select: { machine_type: true } },
  booking: { select: { field: { select: { farmer: { select: { village: true, district: { select: { name: true } } } } } } } },
  events: { orderBy: { id: "asc" }, take: 1, include: { mechanic: { select: { name: true, phone: true } } } },
} satisfies Prisma.MaintenanceTicketInclude;

type Row = {
  contact_phone: string | null;
  plan: { machine_type: string };
  booking: { field: { farmer: { village: string; district: { name: string } } } } | null;
  events: { mechanic: { name: string; phone: string | null } }[]; // the first one is the report
};
/** The village and district are those of the work the machine was on. A report from the workshop has none. */
export const placeOf = ({ contact_phone, plan, booking, events }: Row) => ({
  machine_type: plan.machine_type,
  village: booking?.field.farmer.village ?? null,
  district: booking?.field.farmer.district.name ?? null,
  reported_by: events[0]?.mechanic.name ?? null,
  phone: contact_phone ?? events[0]?.mechanic.phone ?? null,
});
