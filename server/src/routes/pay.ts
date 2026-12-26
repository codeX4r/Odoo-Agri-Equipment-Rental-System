import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type Payout } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { DONE, add, paidHours } from "../lib/pay.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { settings } from "../lib/settings.js";

/** What operators have earned. Only the owner pays. An operator sees their own. */
export const payRouter = Router();
const workOf = (operatorId: number) =>
  ({ ...DONE, payoutId: null, booking: { slots: { some: { active: true, resource: { operatorId } } } } }) satisfies Prisma.JobWhereInput;
const payoutView = (p: Payout & { operator: { name: string } }) => ({
  id: p.id, operator: p.operator.name, hours: p.hours.toFixed(2), wage: p.wage.toFixed(2), amount: p.amount.toFixed(2), paid_at: p.paidAt.toISOString(),
});

payRouter.get("/", requireRole("OWNER", "OPERATOR"), async (req, res) => {
  const { user } = currentAuth(req);
  const mine = user.role === "OPERATOR" ? user.id : undefined;
  const { operatorWage } = await settings(db);
  const operators = await db.user.findMany({ where: { role: "OPERATOR", id: mine }, orderBy: { id: "asc" }, select: { id: true, name: true, phone: true, active: true } });
  const items = await Promise.all(operators.map(async (o) => {
    const jobs = await db.job.findMany({ where: workOf(o.id), select: { meterStart: true, meterEnd: true, earlierHours: true } });
    const hours = add(jobs.map(paidHours));
    return { ...o, jobs: jobs.length, hours: hours.toFixed(2), amount: hours.times(operatorWage).toFixed(2) };
  }));
  const payouts = await db.payout.findMany({ where: { operatorId: mine }, include: { operator: { select: { name: true } } }, orderBy: { id: "desc" }, take: 50 });
  res.json({ wage: operatorWage.toFixed(2), items: items.filter((o) => o.active || o.jobs > 0), payouts: payouts.map(payoutView) });
});

payRouter.post("/", requireRole("OWNER"), async (req, res) => {
  // `amount` is what the owner saw, so work approved a moment ago is never paid unseen.
  const body = z.strictObject({ operator_id: z.int().positive(), amount: z.string().max(20) }).parse(req.body);
  const reply = await writeOnce(req, "pay", body, 201, async (tx, userId) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${body.operator_id} FOR NO KEY UPDATE`;
    const jobs = await tx.job.findMany({ where: workOf(body.operator_id) });
    if (!jobs.length) throw new ApiError(409, "NOTHING_TO_PAY", "This operator has no unpaid work.");
    const { operatorWage: wage } = await settings(tx);
    const hours = add(jobs.map(paidHours));
    const amount = hours.times(wage).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    if (amount.toFixed(2) !== body.amount) throw new ApiError(409, "AMOUNT_CHANGED", `The amount is now ₹${amount.toFixed(2)}. Check it and pay again.`);
    const payout = await tx.payout.create({ data: { operatorId: body.operator_id, hours, wage, amount, paidById: userId }, include: { operator: { select: { name: true } } } });
    await tx.job.updateMany({ where: { id: { in: jobs.map((j) => j.id) } }, data: { payoutId: payout.id } });
    return payoutView(payout);
  });
  res.status(reply.status).json(reply.body);
});
