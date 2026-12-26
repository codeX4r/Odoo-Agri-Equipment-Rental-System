import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { MachineBuffer, ResourceKind, Settings } from "../generated/prisma/client.js";
import { logActivity } from "../lib/activity.js";
import { decimal } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { settings } from "../lib/settings.js";
import { OFFICE } from "../lib/work.js";

/** Tool prices, the operator wage, the working day, normal diesel use, and the discount for many acres. */
export const settingsRouter = Router();
const view = (s: Settings) => ({
  tool_day_rate: s.toolDayRate.toFixed(2),
  tool_late_rate: s.toolLateRate.toFixed(2),
  tool_deposit: s.toolDeposit.toFixed(2),
  operator_wage: s.operatorWage.toFixed(2),
  work_day_hours: s.workDayHours,
  tractor_litres: s.tractorLitres.toFixed(2),
  harvester_litres: s.harvesterLitres.toFixed(2),
  straw_reaper_litres: s.strawReaperLitres.toFixed(2),
  acre_discount_from: s.acreDiscountFrom.toFixed(2),
  acre_discount_percent: s.acreDiscountPercent,
});

settingsRouter.get("/", requireRole(...OFFICE), async (_req, res) => {
  res.json(view(await settings(db)));
});

const money = decimal(6, 2).optional();
const litres = decimal(3, 2).optional();
const body = z
  .strictObject({ tractor_litres: litres, harvester_litres: litres, straw_reaper_litres: litres, tool_day_rate: money, tool_late_rate: money, tool_deposit: money, operator_wage: money, work_day_hours: z.int().min(1).max(24).optional(),
    acre_discount_from: decimal(4, 2).optional(), acre_discount_percent: z.int().min(0).max(90).optional() })
  .refine((b) => Object.keys(b).length > 0, "Send at least one change.");
settingsRouter.patch("/", requireRole("OWNER"), async (req, res) => {
  const b = body.parse(req.body);
  const saved = await db.$transaction(async (tx) => {
    const old: Record<string, string | number> = view(await settings(tx));
    const changed = view(await tx.settings.update({
      where: { id: 1 },
      data: {
        toolDayRate: b.tool_day_rate, toolLateRate: b.tool_late_rate, toolDeposit: b.tool_deposit, operatorWage: b.operator_wage, workDayHours: b.work_day_hours,
        tractorLitres: b.tractor_litres, harvesterLitres: b.harvester_litres, strawReaperLitres: b.straw_reaper_litres,
        acreDiscountFrom: b.acre_discount_from, acreDiscountPercent: b.acre_discount_percent,
      },
    }));
    const detail = Object.entries(changed).filter(([key, value]) => old[key] !== value).map(([key, value]) => `${key.replaceAll("_", " ")}: ${old[key]} to ${value}`);
    if (detail.length) await logActivity(tx, currentAuth(req).user.id, "settings/change", null, detail.join(", "));
    return changed;
  });
  res.json(saved);
});

/** The days after a hire for each kind of machine. */
const days = z.int().min(0).max(30);
const bufferView = (b: MachineBuffer) => ({ kind: b.kind.toLowerCase(), return_days: b.returnDays, maintenance_days: b.maintenanceDays });
settingsRouter.get("/buffers", requireRole(...OFFICE), async (_req, res) => {
  res.json({ items: (await db.machineBuffer.findMany({ orderBy: { kind: "asc" } })).map(bufferView) });
});
settingsRouter.patch("/buffers/:kind", requireRole("OWNER"), async (req, res) => {
  const kind = z.enum(["tractor", "seed_drill", "harvester", "straw_reaper"]).transform((k) => k.toUpperCase() as ResourceKind).parse(req.params.kind);
  const b = z.strictObject({ return_days: days, maintenance_days: days }).parse(req.body);
  const saved = await db.$transaction(async (tx) => {
    const old = await tx.machineBuffer.findUniqueOrThrow({ where: { kind } });
    await logActivity(tx, currentAuth(req).user.id, "settings/change", null, `${kind.toLowerCase().replaceAll("_", " ")} after a hire: return ${old.returnDays} to ${b.return_days}, maintenance ${old.maintenanceDays} to ${b.maintenance_days} days`);
    return tx.machineBuffer.update({ where: { kind }, data: { returnDays: b.return_days, maintenanceDays: b.maintenance_days } });
  });
  res.json(bufferView(saved));
});
