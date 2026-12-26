import type { Prisma } from "../generated/prisma/client.js";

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
