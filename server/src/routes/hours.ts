import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { day, dayEnd, dayStart, id as recordId, today } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK } from "../lib/work.js";

/** Hours each operator worked. Shows no pay, because the wage and what counts as paid time are not decided. */
export const hoursRouter = Router();

const MAX_DAYS = 92;
const hoursQuery = z.object({ from: day.optional(), to: day.optional(), operator_id: recordId.optional() });

hoursRouter.get("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { user } = currentAuth(req);
  const query = hoursQuery.parse(req.query);
  const operatorId = user.role === "OPERATOR" ? user.id : query.operator_id;
  if (!operatorId) throw new ApiError(422, "OPERATOR_REQUIRED", "Choose an operator.");
  const to = query.to ?? today();
  const from = query.from ?? `${to.slice(0, 7)}-01`;
  const days = (dayEnd(to).getTime() - dayStart(from).getTime()) / (24 * 60 * 60 * 1000);
  if (days < 1 || days > MAX_DAYS) throw new ApiError(422, "BAD_PERIOD", `Choose a period of 1 to ${MAX_DAYS} days.`);

  const jobs = await db.job.findMany({
    where: {
      finishedAt: { gte: dayStart(from), lt: dayEnd(to) },
      booking: { slots: { some: { active: true, resource: { operatorId } } } },
    },
    include: { equipment: true, booking: { include: { field: { include: { farmer: true } } } } },
    orderBy: [{ finishedAt: "desc" }, { id: "desc" }],
  });
  const rows = jobs.map((j) => ({ job: j, meter: j.meterEnd!.minus(j.meterStart), idle: j.approvedIdleHours ?? j.idleHours! })); // finished jobs have both
  const total = (values: Prisma.Decimal[]) => values.reduce((sum, v) => sum.plus(v), new Prisma.Decimal(0)).toFixed(2);
  res.json({
    operator_id: operatorId,
    from,
    to,
    meter_hours: total(rows.map((r) => r.meter)),
    idle_hours: total(rows.map((r) => r.idle)),
    items: rows.map(({ job, meter, idle }) => ({
      job_id: job.id,
      finished_at: job.finishedAt!.toISOString(),
      status: job.status.toLowerCase(),
      service: job.booking.service.toLowerCase(),
      farmer: job.booking.field.farmer.name,
      equipment: job.equipment.code,
      meter_hours: meter.toFixed(2),
      idle_hours: idle.toFixed(2),
    })),
  });
});
