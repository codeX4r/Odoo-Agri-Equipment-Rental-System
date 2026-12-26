import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { typeName } from "../lib/machines.js";
import { alert } from "../lib/push.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, lockBooking, meteredMachine } from "../lib/work.js";

/** An operator stops in a field. The ticket reaches the workshop at once and the machine can no longer be booked. */
export const breakdownsRouter = Router();
const body = z.strictObject({ booking_id: z.int().positive().max(2147483647), issue: text(500), location: text(120).optional() });

breakdownsRouter.post("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { booking_id, issue, location } = body.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, user, booking_id); // an operator only reaches assigned work
    return once(tx, req, "breakdowns", { booking_id, issue, location }, 201, async () => {
      if (booking.status !== "SCHEDULED" && booking.status !== "IN_PROGRESS") throw new ApiError(409, "WRONG_STATUS", "This work is already finished.");
      const machine = meteredMachine(booking);
      if (!machine) throw new ApiError(409, "NO_MACHINE", "No machine with an hour meter is assigned. Call the manager.");
      const kind = booking.slots.find((s) => s.resource.equipmentId === machine.id)!.resource.kind;
      const hours = machine.meterHours ?? 0;
      await tx.$queryRaw`SELECT id FROM equipment WHERE id = ${machine.id} FOR UPDATE`;
      const open = await tx.maintenanceTicket.findFirst({ where: { machine_code: machine.code, status: { not: "fixed" } } });
      if (open) throw new ApiError(409, "ALREADY_REPORTED", `${machine.code} is already with the mechanic.`, { ticket_id: open.id });
      const plan = await tx.servicePlan.upsert({
        where: { machine_code: machine.code }, update: {},
        create: { machine_code: machine.code, machine_type: typeName(kind), meter_hours: hours, next_service_hours: Number(hours) + 250 },
      });
      const ticket = await tx.maintenanceTicket.create({
        data: {
          machine_code: machine.code, kind: "breakdown", status: "reported", issue, meter_hours: plan.meter_hours,
          location: location ?? `${booking.field.farmer.village}, ${booking.field.farmer.name}`,
          events: { create: { mechanic_id: user.id, status: "reported" } },
        },
      });
      // Farmers waiting behind this one. The manager moves them and shares the message.
      const waiting = await tx.booking.count({ where: { id: { not: booking_id }, status: "SCHEDULED", slots: { some: { active: true, resource: { equipmentId: machine.id } } } } });
      return { ticket_id: ticket.id, equipment: machine.code, waiting_bookings: waiting };
    });
  });
  res.status(reply.status).json(reply.body);
  const { equipment, ticket_id } = reply.body as { equipment: string; ticket_id: number };
  void alert("MECHANIC", { title: `${equipment} ख़राब हो गई · broke down`, body: issue, url: `/portal/mechanic/tickets/${ticket_id}` });
});
