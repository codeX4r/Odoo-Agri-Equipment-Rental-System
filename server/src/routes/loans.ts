import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type SubsidyStage } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { day, decimal, fromDate, id as recordId, toDate, today } from "../lib/input.js";
import { requireRole } from "../lib/session.js";

/** Bank loans on machines. The page records what was paid. It does not pay the bank. */
export const loansRouter = Router();
loansRouter.use(requireRole("OWNER"));

const loanParts = { equipment: { select: { id: true, code: true } }, payments: { where: { cancelledAt: null }, orderBy: { dueOn: "desc" }, take: 12 } } satisfies Prisma.LoanInclude;
const loanView = (l: Prisma.LoanGetPayload<{ include: typeof loanParts }>) => ({
  id: l.id,
  equipment: l.equipment,
  bank: l.bank,
  emi: l.emi.toFixed(2),
  next_due: l.left ? fromDate(l.nextDue) : null,
  left: l.left,
  status: !l.left ? "paid" : fromDate(l.nextDue) < today() ? "overdue" : fromDate(l.nextDue) === today() ? "due_today" : "due",
  payments: l.payments.map((p) => ({ id: p.id, due_on: fromDate(p.dueOn), paid_on: fromDate(p.paidOn), amount: p.amount.toFixed(2) })),
});

/** The same day some months later, or the last day of a shorter month. */
function moveMonths(date: Date, count: number, dueDay: number) {
  const month = date.getUTCMonth() + count;
  const last = new Date(Date.UTC(date.getUTCFullYear(), month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(date.getUTCFullYear(), month, Math.min(dueDay, last)));
}

loansRouter.get("/", async (_req, res) => {
  res.json({ items: (await db.loan.findMany({ include: loanParts, orderBy: [{ nextDue: "asc" }, { id: "asc" }] })).map(loanView) });
});

const loanBody = z.strictObject({ equipment_id: z.int().positive(), bank: text(100), emi: decimal(9, 2), next_due: day, left: z.int().min(1).max(600) });
loansRouter.post("/", async (req, res) => {
  const body = loanBody.parse(req.body);
  const reply = await writeOnce(req, "loans", body, 201, async (tx) => {
    if (!(await tx.equipment.findUnique({ where: { id: body.equipment_id } }))) throw new ApiError(404, "NOT_FOUND", "Machine not found.");
    const nextDue = toDate(body.next_due);
    return loanView(await tx.loan.create({
      data: { equipmentId: body.equipment_id, bank: body.bank, emi: body.emi, left: body.left, nextDue, dueDay: nextDue.getUTCDate() }, include: loanParts,
    }));
  });
  res.status(reply.status).json(reply.body);
});

async function lockLoan(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM loans WHERE id = ${id} FOR UPDATE`;
  const loan = await tx.loan.findUnique({ where: { id } });
  if (!loan) throw new ApiError(404, "NOT_FOUND", "Loan not found.");
  return loan;
}

// `due_on` is the instalment the owner saw, so pressing twice never pays the next one too.
const emiBody = z.strictObject({ due_on: day, paid_on: day.optional() });
loansRouter.post("/:id/payments", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = emiBody.parse(req.body);
  const reply = await writeOnce(req, `loans/${id}/payments`, body, 201, async (tx, userId) => {
    const loan = await lockLoan(tx, id);
    if (!loan.left || fromDate(loan.nextDue) !== body.due_on) throw new ApiError(409, "WRONG_STATUS", "This instalment is already recorded.");
    if (body.paid_on && body.paid_on > today()) throw new ApiError(422, "FUTURE_TIME", "The payment cannot be in the future.");
    await tx.loanPayment.create({ data: { loanId: id, dueOn: loan.nextDue, amount: loan.emi, paidOn: toDate(body.paid_on ?? today()), recordedById: userId } });
    return loanView(await tx.loan.update({ where: { id }, data: { left: { decrement: 1 }, nextDue: moveMonths(loan.nextDue, 1, loan.dueDay) }, include: loanParts }));
  });
  res.status(reply.status).json(reply.body);
});

/** Takes back the last instalment, when it was recorded by mistake. */
loansRouter.post("/:id/payments/undo", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ due_on: day, reason: text(500) }).parse(req.body);
  const reply = await writeOnce(req, `loans/${id}/payments/undo`, body, 200, async (tx) => {
    await lockLoan(tx, id);
    const last = await tx.loanPayment.findFirst({ where: { loanId: id, cancelledAt: null }, orderBy: { dueOn: "desc" } });
    if (!last || fromDate(last.dueOn) !== body.due_on) throw new ApiError(409, "WRONG_STATUS", "Only the last instalment can be taken back.");
    await tx.loanPayment.update({ where: { id: last.id }, data: { cancelledAt: new Date() } });
    return loanView(await tx.loan.update({ where: { id }, data: { left: { increment: 1 }, nextDue: last.dueOn }, include: loanParts }));
  });
  res.status(reply.status).json(reply.body);
});

/** The government's share of a new machine. */
export const subsidiesRouter = Router();
subsidiesRouter.use(requireRole("OWNER"));

const STAGES: SubsidyStage[] = ["APPLIED", "PAPERS_CHECKED", "INSPECTED", "APPROVED", "RECEIVED"];
// A rejected claim has no place in the list of stages, so it has no next one either.
const nextOf = (stage: SubsidyStage) => (stage === "REJECTED" ? undefined : STAGES[STAGES.indexOf(stage) + 1]);
const subsidyParts = { equipment: { select: { id: true, code: true } }, steps: { orderBy: { id: "asc" } } } satisfies Prisma.SubsidyInclude;
const subsidyView = (s: Prisma.SubsidyGetPayload<{ include: typeof subsidyParts }>) => ({
  id: s.id,
  equipment: s.equipment,
  price: s.price.toFixed(2),
  percent: Number(s.percent),
  claim: s.price.times(s.percent).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2),
  stage: s.stage.toLowerCase(),
  next_stage: nextOf(s.stage)?.toLowerCase() ?? null,
  received: s.received?.toFixed(2) ?? null,
  steps: s.steps.map((x) => ({ stage: x.stage.toLowerCase(), done_on: fromDate(x.doneOn), note: x.note })),
});

subsidiesRouter.get("/", async (_req, res) => {
  res.json({ items: (await db.subsidy.findMany({ include: subsidyParts, orderBy: { id: "asc" } })).map(subsidyView) });
});

const claimBody = z.strictObject({ equipment_id: z.int().positive(), price: decimal(12, 2), percent: decimal(3, 2).default("40"), applied_on: day });
subsidiesRouter.post("/", async (req, res) => {
  const body = claimBody.parse(req.body);
  if (Number(body.percent) > 100) throw new ApiError(422, "INVALID_INPUT", "The share cannot be more than 100%.");
  const reply = await writeOnce(req, "subsidies", body, 201, async (tx, userId) => {
    if (body.applied_on > today()) throw new ApiError(422, "FUTURE_TIME", "The day cannot be in the future.");
    if (!(await tx.equipment.findUnique({ where: { id: body.equipment_id } }))) throw new ApiError(404, "NOT_FOUND", "Machine not found.");
    if (await tx.subsidy.findUnique({ where: { equipmentId: body.equipment_id } })) throw new ApiError(409, "ALREADY_EXISTS", "This machine already has a claim.");
    return subsidyView(await tx.subsidy.create({
      data: { equipmentId: body.equipment_id, price: body.price, percent: body.percent, steps: { create: { stage: "APPLIED", doneOn: toDate(body.applied_on), userId } } }, include: subsidyParts,
    }));
  });
  res.status(reply.status).json(reply.body);
});

const stepBody = z.strictObject({
  stage: z.enum(["papers_checked", "inspected", "approved", "received", "rejected"]).transform((s) => s.toUpperCase() as SubsidyStage),
  done_on: day, note: text(500).optional(), received: decimal(12, 2).optional(),
});
subsidiesRouter.post("/:id/steps", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = stepBody.parse(req.body);
  const reply = await writeOnce(req, `subsidies/${id}/steps`, body, 201, async (tx, userId) => {
    await tx.$queryRaw`SELECT id FROM subsidies WHERE id = ${id} FOR UPDATE`;
    const claim = await tx.subsidy.findUnique({ where: { id }, include: subsidyParts });
    if (!claim) throw new ApiError(404, "NOT_FOUND", "Claim not found.");
    const next = nextOf(claim.stage);
    if (!next || (body.stage !== next && body.stage !== "REJECTED")) throw new ApiError(409, "WRONG_STATUS", "This claim is not at that step.", { status: claim.stage.toLowerCase() });
    if (body.done_on > today()) throw new ApiError(422, "FUTURE_TIME", "The day cannot be in the future.");
    if (toDate(body.done_on) < claim.steps.at(-1)!.doneOn) throw new ApiError(422, "BAD_PERIOD", "This step cannot be before the last one.");
    if ((body.stage === "RECEIVED") !== (body.received !== undefined)) throw new ApiError(422, "INVALID_INPUT", "Enter the amount when the money arrives.");
    await tx.subsidyStep.create({ data: { subsidyId: id, stage: body.stage, doneOn: toDate(body.done_on), note: body.note, userId } });
    return subsidyView(await tx.subsidy.update({ where: { id }, data: { stage: body.stage, received: body.received }, include: subsidyParts }));
  });
  res.status(reply.status).json(reply.body);
});
