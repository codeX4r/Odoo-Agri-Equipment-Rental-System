import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type PaymentMethod, type ResourceKind } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { day, dayEnd, dayStart, toDate, today } from "../lib/input.js";
import { DONE, add, machineShares } from "../lib/pay.js";
import { requireRole } from "../lib/session.js";
import { settings } from "../lib/settings.js";
import { OFFICE, billedQuantity } from "../lib/work.js";

/** The owner's question: which machines made money, which sat idle, and what came in. */
export const reportsRouter = Router();
const DAY_MS = 24 * 60 * 60 * 1000;
const query = z.object({ from: day, to: day.default(() => today()) });

function periodOf(input: unknown) {
  const { from, to } = query.parse(input);
  const until = to > today() ? today() : to; // days still to come are not idle
  const days = Math.round((dayEnd(until).getTime() - dayStart(from).getTime()) / DAY_MS);
  if (days < 1 || days > 400) throw new ApiError(422, "BAD_PERIOD", "Choose a period of 1 to 400 days that has started.");
  return { from, until, days, period: { gte: dayStart(from), lt: dayEnd(until) } };
}

reportsRouter.get("/money", requireRole("OWNER"), async (req, res) => {
  const { from, until, days, period } = periodOf(req.query);

  const [{ operatorWage, workDayHours }, machines, jobs, fuel, repairs, bills, payments, tools, emis] = await Promise.all([
    settings(db),
    db.equipment.findMany({ where: { resource: { kind: { in: ["TRACTOR", "HARVESTER", "STRAW_REAPER"] } } }, include: { resource: true }, orderBy: { code: "asc" } }),
    db.job.findMany({ where: { ...DONE, finishedAt: period }, include: { booking: true, earlierParts: true, payout: { select: { wage: true } } } }),
    db.fuelFill.groupBy({ by: ["equipmentId"], where: { filledAt: period, cancelledAt: null }, _sum: { cost: true, litres: true } }),
    db.maintenanceTicket.groupBy({ by: ["machine_code"], where: { fixed_at: period }, _sum: { parts_cost: true } }),
    db.invoice.aggregate({ where: { createdAt: period, oldDue: false, cancelledAt: null }, _sum: { total: true }, _count: true }),
    db.payment.groupBy({ by: ["method"], where: { receivedAt: period, cancelledAt: null }, _sum: { amount: true } }),
    db.invoiceTool.aggregate({ where: { active: true, loan: { returnedAt: period } }, _sum: { amount: true }, _count: true }),
    db.loanPayment.aggregate({ where: { paidOn: { gte: toDate(from), lte: toDate(until) }, cancelledAt: null }, _sum: { amount: true } }),
  ]);
  const zero = new Prisma.Decimal(0);
  const available = days * workDayHours;
  // A job that moved to another machine is income for both, by the hours each worked.
  const shares = jobs.flatMap((j) => {
    const amount = billedQuantity(j)!.times(j.booking.rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    return machineShares(j).map((s) => ({ ...s, stopped: j.status === "STOPPED", income: amount.times(s.share), wage: j.payout?.wage ?? operatorWage }));
  });
  const sharesOf = Map.groupBy(shares, (s) => s.equipmentId);
  const fuelOf = new Map(fuel.map((f) => [f.equipmentId, f._sum.cost]));
  const repairOf = new Map(repairs.map((r) => [r.machine_code, r._sum.parts_cost]));
  const rows = machines.map((m) => {
    const work = sharesOf.get(m.id) ?? [];
    const hours = add(work.map((s) => s.hours));
    const income = add(work.map((s) => s.income));
    const diesel = fuelOf.get(m.id) ?? zero;
    const repair = repairOf.get(m.code) ?? zero;
    const wages = add(work.map((s) => s.hours.times(s.wage)));
    const cost = diesel.plus(repair).plus(wages);
    return { code: m.code, kind: m.resource!.kind.toLowerCase(), jobs: work.filter((s) => !s.stopped).length, hours, income, diesel, repair, wages, cost, left: income.minus(cost) };
  });
  const total = (key: "hours" | "income" | "diesel" | "repair" | "wages" | "cost" | "left") => add(rows.map((r) => r[key])).toFixed(2);
  const received = (method: PaymentMethod) => payments.find((p) => p.method === method)?._sum.amount ?? zero;
  const share = (hours: Prisma.Decimal, of: number) => Math.min(100, Math.round((1000 * Number(hours)) / of) / 10);
  res.json({
    from,
    to: until,
    available_hours: available,
    billed: (bills._sum.total ?? zero).toFixed(2),
    bills: bills._count,
    received_cash: received("CASH").toFixed(2),
    received_upi: received("UPI").toFixed(2),
    received_online: received("ONLINE").toFixed(2),
    tool_income: (tools._sum.amount ?? zero).toFixed(2),
    tool_returns: tools._count,
    loan_payments: (emis._sum.amount ?? zero).toFixed(2),
    jobs: jobs.filter((j) => j.status !== "STOPPED").length,
    litres: add(fuel.map((f) => f._sum.litres ?? zero)).toFixed(2),
    hours: total("hours"), income: total("income"), diesel: total("diesel"), repairs: total("repair"), wages: total("wages"), cost: total("cost"), left: total("left"),
    busy_percent: rows.length ? share(add(rows.map((r) => r.hours)), available * rows.length) : 0,
    machines: rows.map((r) => ({
      code: r.code, kind: r.kind, jobs: r.jobs, hours: r.hours.toFixed(2), busy_percent: share(r.hours, available),
      income: r.income.toFixed(2), diesel: r.diesel.toFixed(2), repairs: r.repair.toFixed(2), wages: r.wages.toFixed(2), cost: r.cost.toFixed(2), left: r.left.toFixed(2),
    })),
  });
});

/** More than this above normal is worth asking about. Below it can be a full tank carried over. */
const HIGH_USE = 1.25;
/** Where did the diesel go? Litres filled against hours on the meter, and fills nobody linked to a job. */
reportsRouter.get("/diesel", requireRole(...OFFICE), async (req, res) => {
  const { from, until, period } = periodOf(req.query);
  const normal = await settings(db);
  const litresFor: Partial<Record<ResourceKind, Prisma.Decimal>> = { TRACTOR: normal.tractorLitres, HARVESTER: normal.harvesterLitres, STRAW_REAPER: normal.strawReaperLitres };
  const [machines, fills, jobs] = await Promise.all([
    db.equipment.findMany({ where: { resource: { kind: { in: ["TRACTOR", "HARVESTER", "STRAW_REAPER"] } } }, include: { resource: true }, orderBy: { code: "asc" } }),
    db.fuelFill.findMany({ where: { filledAt: period, cancelledAt: null }, select: { equipmentId: true, jobId: true, litres: true } }),
    db.job.findMany({ where: { finishedAt: period }, include: { earlierParts: true } }),
  ]);
  const sharesOf = Map.groupBy(jobs.flatMap(machineShares), (s) => s.equipmentId);
  const fillsOf = Map.groupBy(fills, (f) => f.equipmentId);
  const rows = machines.map((m) => {
    const mine = fillsOf.get(m.id) ?? [];
    const litres = add(mine.map((f) => f.litres));
    const hours = add((sharesOf.get(m.id) ?? []).map((s) => s.hours));
    const expected = hours.times(litresFor[m.resource!.kind]!);
    return {
      code: m.code, kind: m.resource!.kind.toLowerCase(), hours: hours.toFixed(2), litres: litres.toFixed(2),
      litres_per_hour: hours.isZero() ? null : litres.div(hours).toFixed(1),
      expected_litres: expected.toFixed(1),
      no_job_litres: add(mine.filter((f) => !f.jobId).map((f) => f.litres)).toFixed(2),
      extra_litres: Prisma.Decimal.max(0, litres.minus(expected)).toFixed(1),
      high: litres.gt(expected.times(HIGH_USE)),
    };
  });
  res.json({ from, to: until, machines: rows.filter((r) => Number(r.litres) || Number(r.hours)) });
});
