import { Router } from "express";
import { z } from "zod";
import { db, together } from "../db.js";
import type { Prisma, ResourceKind } from "../generated/prisma/client.js";
import { logActivity } from "../lib/activity.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { id as recordId, quantity, text } from "../lib/input.js";
import { typeName } from "../lib/machines.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { OFFICE, setMeter } from "../lib/work.js";

/** Machines and seed drills that can be booked. */
export const equipmentRouter = Router();

const parts = {
  resource: {
    include: { slots: { where: { active: true, OR: [{ booking: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } } }, { released: false, readyAt: { not: null } }] }, include: { booking: { select: { id: true, status: true, endAt: true, job: { select: { status: true } } } } }, orderBy: { busyFrom: "asc" } } },
  },
} satisfies Prisma.EquipmentInclude;

export async function machineViews(tx: Prisma.TransactionClient, where: Prisma.EquipmentWhereInput = {}) {
  const [machines, plans, repairs] = await together(tx, [
    () => tx.equipment.findMany({ where: { resource: { isNot: null }, ...where }, include: parts, orderBy: { code: "asc" } }),
    () => tx.servicePlan.findMany(),
    () => tx.maintenanceTicket.findMany({ where: { status: { not: "fixed" } }, orderBy: { id: "asc" } }),
  ]);
  const planOf = new Map(plans.map((p) => [p.machine_code, p]));
  const repairOf = Map.groupBy(repairs, (t) => t.machine_code);
  const now = new Date();
  return machines.map((m) => {
    const bookings = m.resource!.slots.map((s) => s.booking);
    const repair = repairOf.get(m.code)?.[0];
    const slot = m.resource!.slots.find((s) => !s.released && s.busyFrom <= now && s.busyUntil > now);
    // The hire is over and the machine is on its way back or being checked.
    const back = slot?.returnUntil && slot.booking.endAt! <= now && slot.booking.job?.status !== "RUNNING" ? (now < slot.returnUntil ? "returning" : "maintenance") : null;
    const next = planOf.get(m.code)?.next_service_hours;
    return {
      id: m.id,
      code: m.code,
      kind: m.resource!.kind.toLowerCase(),
      meter_hours: m.meterHours?.toFixed(2) ?? null,
      next_service_hours: next?.toFixed(1) ?? null,
      status: !m.inUse ? "out_of_use" : repair ? (repair.kind === "breakdown" ? "breakdown" : "in_repair") : back ? back : bookings.some((b) => b.status === "IN_PROGRESS") ? "working" : "available",
      issue: repair?.issue ?? null,
      busy_until: slot?.busyUntil.toISOString() ?? null, // reserved right now, with the drive, or the days after a hire
      ready_at: repair?.ready_at?.toISOString() ?? null,
      booking_ids: bookings.filter((b) => b.status === "SCHEDULED").map((b) => b.id),
    };
  });
}

equipmentRouter.get("/", requireRole(...OFFICE), async (_req, res) => {
  res.json({ items: await machineViews(db) });
});

const kinds = z.enum(["tractor", "seed_drill", "harvester", "straw_reaper"]).transform((k) => k.toUpperCase() as ResourceKind);
const addBody = z
  .strictObject({
    code: z.string().trim().regex(/^[a-z0-9_-]{1,40}$/i, "Use letters, numbers and dashes.").toUpperCase(),
    kind: kinds,
    meter_hours: quantity(7).optional(),
    next_service_hours: quantity(7).optional(),
  })
  .refine((b) => b.kind === "SEED_DRILL" || (b.meter_hours && b.next_service_hours), "Enter the engine hours and the next service.");

equipmentRouter.post("/", requireRole("OWNER"), async (req, res) => {
  const body = addBody.parse(req.body);
  const reply = await writeOnce(req, "equipment", body, 201, async (tx) => {
    if (await tx.equipment.findUnique({ where: { code: body.code } })) throw new ApiError(409, "ALREADY_EXISTS", `${body.code} is already in the list.`);
    const engine = body.kind !== "SEED_DRILL";
    const { id } = await tx.equipment.create({
      data: { code: body.code, meterHours: engine ? body.meter_hours : null, resource: { create: { kind: body.kind } } },
    });
    // The mechanic plans its service from the same hours.
    if (engine && !(await tx.servicePlan.findUnique({ where: { machine_code: body.code } }))) {
      await tx.servicePlan.create({
        data: { machine_code: body.code, machine_type: typeName(body.kind), meter_hours: body.meter_hours!, next_service_hours: body.next_service_hours! },
      });
    }
    return (await machineViews(tx, { id }))[0]!;
  });
  res.status(reply.status).json(reply.body);
});

/** The hour meter was read wrong or replaced. Correct a wrong job first, because its hours and pay come from its own readings. */
equipmentRouter.post("/:id/meter", requireRole("OWNER"), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ meter_hours: quantity(7), reason: text }).parse(req.body);
  const reply = await writeOnce(req, `equipment/${id}/meter`, body, 200, async (tx) => {
    await tx.$queryRaw`SELECT id FROM equipment WHERE id = ${id} FOR UPDATE`;
    const machine = await tx.equipment.findUnique({ where: { id } });
    if (!machine?.meterHours) throw new ApiError(404, "NOT_FOUND", "No machine with an hour meter has this number.");
    if (await tx.job.findFirst({ where: { equipmentId: id, status: "RUNNING" } })) throw new ApiError(409, "MACHINE_IN_USE", `${machine.code} is working now. Correct the job instead.`);
    await setMeter(tx, id, body.meter_hours);
    return (await machineViews(tx, { id }))[0]!;
  });
  res.status(reply.status).json(reply.body);
});

equipmentRouter.patch("/:id", requireRole("OWNER"), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const { in_use } = z.strictObject({ in_use: z.boolean() }).parse(req.body);
  const [machine] = await machineViews(db, { id });
  if (!machine) throw new ApiError(404, "NOT_FOUND", "Machine not found.");
  if (!in_use && (machine.booking_ids.length || machine.status === "working")) {
    throw new ApiError(409, "MACHINE_BOOKED", "This machine has booked work. Move it first.", { booking_ids: machine.booking_ids });
  }
  await db.$transaction(async (tx) => {
    await tx.equipment.update({ where: { id }, data: { inUse: in_use } });
    await logActivity(tx, currentAuth(req).user.id, in_use ? "equipment/use" : "equipment/stop", id, machine.code);
  });
  res.json((await machineViews(db, { id }))[0]);
});
