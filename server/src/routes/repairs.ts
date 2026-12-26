import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { id as recordId } from "../lib/input.js";
import { alert } from "../lib/push.js";
import { placeOf, repairParts } from "../lib/repairs.js";
import { requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";

/** What the office needs to know about the workshop. The office chooses the mechanic, who then does the repair. */
export const repairsRouter = Router();

repairsRouter.use(requireRole(...OFFICE));

repairsRouter.get("/", async (_req, res) => {
  const [open, fixed, plans, parts, mechanics] = await Promise.all([
    db.maintenanceTicket.findMany({
      where: { status: { not: "fixed" } }, orderBy: [{ kind: "asc" }, { id: "asc" }],
      include: { ...repairParts, assigned_to: { select: { id: true, name: true } }, events: { orderBy: { id: "asc" }, include: { mechanic: { select: { name: true, phone: true } }, needed_part: true } } },
    }),
    db.maintenanceTicket.findMany({ where: { status: "fixed" }, orderBy: [{ fixed_at: "desc" }, { id: "desc" }], take: 20 }),
    db.servicePlan.findMany({ orderBy: { machine_code: "asc" } }),
    db.sparePart.findMany({ where: { stock: { lt: db.sparePart.fields.minimum } }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { role: "MECHANIC", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, _count: { select: { repairs: { where: { status: { not: "fixed" } } } } } } }),
  ]);
  const ticket = (t: (typeof fixed)[number]) => ({
    id: t.id, machine_code: t.machine_code, kind: t.kind, status: t.status, issue: t.issue, location: t.location,
    reported_at: t.reported_at.toISOString(), ready_at: t.ready_at?.toISOString() ?? null, fixed_at: t.fixed_at?.toISOString() ?? null,
    work_done: t.work_done, parts_cost: t.parts_cost.toFixed(2),
  });
  res.json({
    open: open.map((t) => {
      const needed = t.status === "waiting_for_part" ? t.events.findLast((e) => e.needed_part)?.needed_part : null;
      return {
        ...ticket(t),
        ...placeOf(t),
        mechanic: t.assigned_to,
        assigned_at: t.assigned_at?.toISOString() ?? null,
        needed_part: needed ? { name: needed.name, stock: needed.stock } : null,
        steps: t.events.map((e) => ({ id: e.id, status: e.status, by: e.mechanic.name, at: e.created_at.toISOString(), part: e.needed_part?.name ?? null })),
      };
    }),
    mechanics: mechanics.map((m) => ({ id: m.id, name: m.name, open: m._count.repairs })),
    fixed: fixed.map(ticket),
    service_due: plans
      .map((p) => ({ machine_code: p.machine_code, hours_left: Number(p.next_service_hours.minus(p.meter_hours)) }))
      .filter((p) => p.hours_left <= 50)
      .sort((a, b) => a.hours_left - b.hours_left),
    parts_low: parts.map((p) => ({ name: p.name, fits: p.fits, stock: p.stock, minimum: p.minimum })),
  });
});

/** Reports that wait for a mechanic. Short, because every page of the manager asks for it. */
repairsRouter.get("/unassigned", async (_req, res) => {
  const rows = await db.maintenanceTicket.findMany({ where: { assigned_to_id: null, status: { not: "fixed" } }, orderBy: { id: "asc" }, take: 20, include: repairParts });
  res.json({ items: rows.map((t) => ({ id: t.id, machine_code: t.machine_code, issue: t.issue, location: t.location, ...placeOf(t) })) });
});

/** The manager gives a report to a mechanic, or moves an open repair to another one. */
repairsRouter.post("/:id/assign", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ mechanic_id: z.int().positive().max(2147483647) }).parse(req.body);
  const reply = await writeOnce(req, `repairs/${id}/assign`, body, 200, async (tx) => {
    const mechanic = await tx.user.findFirst({ where: { id: body.mechanic_id, role: "MECHANIC", active: true }, select: { id: true, name: true } });
    if (!mechanic) throw new ApiError(404, "NOT_FOUND", "Mechanic not found.");
    const { count } = await tx.maintenanceTicket.updateMany({ where: { id, status: { not: "fixed" } }, data: { assigned_to_id: mechanic.id, assigned_at: new Date() } });
    const ticket = await tx.maintenanceTicket.findUnique({ where: { id }, include: repairParts });
    if (!ticket) throw new ApiError(404, "NOT_FOUND", "Repair not found.");
    if (!count) throw new ApiError(409, "WRONG_STATUS", "This machine is already fixed.");
    return { id, machine_code: ticket.machine_code, issue: ticket.issue, mechanic, ...placeOf(ticket) };
  });
  res.status(reply.status).json(reply.body);
  const { machine_code, issue, village } = reply.body as { machine_code: string; issue: string; village: string | null };
  void alert({ id: body.mechanic_id, role: "MECHANIC" }, { title: `${machine_code} की मरम्मत आपको मिली · repair for you`, body: [issue, village].filter(Boolean).join(" · "), url: `/portal/mechanic/tickets/${id}` });
});
