import { Router } from "express";
import { db } from "../db.js";
import { requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";

/** What the office needs to know about the workshop. Only mechanics change it. */
export const repairsRouter = Router();

repairsRouter.get("/", requireRole(...OFFICE), async (_req, res) => {
  const [open, fixed, plans, parts] = await Promise.all([
    db.maintenanceTicket.findMany({
      where: { status: { not: "fixed" } }, orderBy: [{ kind: "asc" }, { id: "asc" }],
      include: { events: { orderBy: { id: "asc" }, include: { mechanic: { select: { name: true } }, needed_part: true } } },
    }),
    db.maintenanceTicket.findMany({ where: { status: "fixed" }, orderBy: [{ fixed_at: "desc" }, { id: "desc" }], take: 20 }),
    db.servicePlan.findMany({ orderBy: { machine_code: "asc" } }),
    db.sparePart.findMany({ where: { stock: { lt: db.sparePart.fields.minimum } }, orderBy: { name: "asc" } }),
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
        reported_by: t.events[0]?.mechanic.name ?? null,
        needed_part: needed ? { name: needed.name, stock: needed.stock } : null,
        steps: t.events.map((e) => ({ id: e.id, status: e.status, by: e.mechanic.name, at: e.created_at.toISOString(), part: e.needed_part?.name ?? null })),
      };
    }),
    fixed: fixed.map(ticket),
    service_due: plans
      .map((p) => ({ machine_code: p.machine_code, hours_left: Number(p.next_service_hours.minus(p.meter_hours)) }))
      .filter((p) => p.hours_left <= 50)
      .sort((a, b) => a.hours_left - b.hours_left),
    parts_low: parts.map((p) => ({ name: p.name, fits: p.fits, stock: p.stock, minimum: p.minimum })),
  });
});
