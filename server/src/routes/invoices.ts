import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { env } from "../env.js";
import { Prisma, type PaymentMethod } from "../generated/prisma/client.js";
import { logActivity } from "../lib/activity.js";
import { billTool, lockInvoice, makeBill, takePayment } from "../lib/billing.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { day, dayStart, decimal, id as recordId, pageQuery, paged, toDate, today } from "../lib/input.js";
import { invoiceParts, invoiceView, money } from "../lib/invoices.js";
import { dropNotices } from "../lib/notices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { settle } from "../lib/tools.js";
import { OFFICE } from "../lib/work.js";

/** Bills made from approved work, and the money received for them. Farm machine hire carries no GST. */
export const invoicesRouter = Router();
invoicesRouter.use(requireRole(...OFFICE));

const isOpen = { cancelledAt: null, paid: { lt: db.invoice.fields.total } } satisfies Prisma.InvoiceWhereInput;

invoicesRouter.get("/", async (req, res) => {
  const { status, search, farmer_id, cursor, limit } = z
    .object({ status: z.enum(["open", "paid", "cancelled"]).optional(), search: text(100).optional(), farmer_id: recordId.optional(), ...pageQuery.shape })
    .parse(req.query);
  const number = /^(?:inv-?)?(\d{1,9})$/i.exec(search ?? "")?.[1];
  const contains = { contains: search, mode: "insensitive" } as const;
  const rows = await db.invoice.findMany({
    where: {
      farmerId: farmer_id,
      AND: [
        status === "open" ? isOpen : status === "paid" ? { cancelledAt: null, NOT: isOpen } : status === "cancelled" ? { cancelledAt: { not: null } } : {},
        search ? { OR: [{ farmer: { OR: [{ name: contains }, { village: contains }, { phone: { contains: search } }] } }, ...(number ? [{ id: Number(number) }] : [])] } : {},
      ],
    },
    include: invoiceParts,
    orderBy: { id: "desc" },
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  res.json(paged(rows, limit, invoiceView));
});

/** Totals over every bill, so a long list cannot make them wrong. */
invoicesRouter.get("/summary", async (_req, res) => {
  const start = dayStart(today());
  const week = new Date(start.getTime() - 6 * 24 * 60 * 60 * 1000);
  const [billedToday, billedWeek, received, open, lateTools] = await Promise.all([
    db.invoice.aggregate({ where: { createdAt: { gte: start }, oldDue: false, cancelledAt: null }, _sum: { total: true }, _count: true }),
    db.invoice.aggregate({ where: { createdAt: { gte: week }, oldDue: false, cancelledAt: null }, _sum: { total: true }, _count: true }),
    db.payment.aggregate({ where: { receivedAt: { gte: start }, cancelledAt: null }, _sum: { amount: true } }),
    db.invoice.findMany({ where: isOpen, select: { total: true, paid: true, farmerId: true, farmer: { select: { village: true } } } }),
    db.toolLoan.findMany({ where: { returnedAt: null, dueOn: { lt: toDate(today()) } } }),
  ]);
  const villages = new Map<string, Prisma.Decimal>();
  for (const i of open) villages.set(i.farmer.village, (villages.get(i.farmer.village) ?? new Prisma.Decimal(0)).plus(i.total).minus(i.paid));
  res.json({
    billed_today: money(billedToday._sum.total),
    bills_today: billedToday._count,
    billed_week: money(billedWeek._sum.total),
    bills_week: billedWeek._count,
    received_today: money(received._sum.amount),
    owed: money([...villages.values()].reduce((a, b) => a.plus(b), new Prisma.Decimal(0))),
    open_bills: open.length,
    farmers_owing: new Set(open.map((i) => i.farmerId)).size,
    // Not on a bill yet, because it grows every day until the tool is back.
    late_tools: lateTools.length,
    late_tools_owed: money(lateTools.reduce((sum, l) => sum.plus(settle(l, new Prisma.Decimal(0)).collected), new Prisma.Decimal(0))),
    owed_by_village: [...villages].sort((a, b) => b[1].cmp(a[1])).map(([village, owed]) => ({ village, owed: money(owed) })),
  });
});

invoicesRouter.get("/:id", async (req, res) => {
  const row = await db.invoice.findUnique({ where: { id: recordId.parse(req.params.id) }, include: invoiceParts });
  if (!row) throw new ApiError(404, "NOT_FOUND", "Bill not found.");
  res.json({ ...invoiceView(row), online_payment: env.TEST_PAYMENTS && !row.farmer.userId });
});

/** One bill for one farmer, with a line for each approved job. */
invoicesRouter.post("/", async (req, res) => {
  const body = z.strictObject({ job_ids: z.array(z.int().positive()).min(1).max(50) }).parse(req.body);
  const reply = await writeOnce(req, "invoices", body, 201, async (tx) => invoiceView(await makeBill(tx, body.job_ids)));
  res.status(reply.status).json(reply.body);
});

export const payBody = z
  .strictObject({ amount: decimal(9, 2), method: z.enum(["cash", "upi"]).transform((m) => m.toUpperCase() as PaymentMethod), reference: text(100).optional() })
  .refine((b) => (b.method === "UPI") === (b.reference !== undefined), { path: ["reference"], message: "A UPI payment needs its reference, and cash has none." });

invoicesRouter.post("/:id/payments", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = payBody.parse(req.body);
  const reply = await writeOnce(req, `invoices/${id}/payments`, body, 201, async (tx, userId) => invoiceView(await takePayment(tx, id, body, userId)));
  res.status(reply.status).json(reply.body);
});

/** One payment for everything a farmer owes. The oldest bill is paid first. */
invoicesRouter.post("/farmer/:farmerId/payments", async (req, res) => {
  const farmerId = recordId.parse(req.params.farmerId);
  const body = payBody.parse(req.body);
  const reply = await writeOnce(req, `invoices/farmer/${farmerId}/payments`, body, 201, async (tx, userId) => {
    await tx.$queryRaw`SELECT id FROM invoices WHERE farmer_id = ${farmerId} AND cancelled_at IS NULL AND paid < total ORDER BY id FOR UPDATE`;
    const bills = await tx.invoice.findMany({ where: { farmerId, ...isOpen }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const owed = bills.reduce((sum, b) => sum.plus(b.total).minus(b.paid), new Prisma.Decimal(0));
    let left = new Prisma.Decimal(body.amount);
    if (owed.lt(left)) throw new ApiError(422, "TOO_MUCH", `Only ₹${owed.toFixed(2)} is left to pay.`, { balance: owed.toFixed(2) });
    const paid: { invoice_id: number; amount: string }[] = [];
    const closed: number[] = [];
    for (const b of bills) {
      if (left.isZero()) break;
      const balance = b.total.minus(b.paid);
      const amount = Prisma.Decimal.min(left, balance);
      if (amount.equals(balance)) closed.push(b.id);
      paid.push({ invoice_id: b.id, amount: amount.toFixed(2) });
      left = left.minus(amount);
    }
    // One transfer has one number, which can only be used once, so the parts are counted.
    const reference = body.reference?.toUpperCase();
    const parts = paid.map((p, i) => ({ invoiceId: p.invoice_id, amount: p.amount, method: body.method, receivedById: userId, reference: reference && (i ? `${reference} (${i + 1})` : reference) }));
    if (reference && (await tx.payment.findFirst({ where: { reference: { in: parts.map((p) => p.reference!) }, cancelledAt: null } }))) {
      throw new ApiError(409, "REFERENCE_USED", "This UPI reference is already recorded.");
    }
    await tx.payment.createMany({ data: parts });
    if (closed.length) await tx.$executeRaw`UPDATE invoices SET paid = total WHERE id IN (${Prisma.join(closed)})`;
    const last = paid.at(-1);
    if (last && !closed.includes(last.invoice_id)) await tx.invoice.update({ where: { id: last.invoice_id }, data: { paid: { increment: last.amount } } });
    await tx.notice.deleteMany({ where: { invoiceId: { in: closed }, sentAt: null } }); // a paid bill needs no reminder
    return { farmer_id: farmerId, bills: paid, balance: money(owed.minus(body.amount)) };
  });
  res.status(reply.status).json(reply.body);
});

const reasonBody = z.strictObject({ reason: text(500) });

/** A payment typed in by mistake. It stays in the records with the reason, and the balance goes back up. */
invoicesRouter.post("/:id/payments/:paymentId/cancel", async (req, res) => {
  const [id, paymentId] = [recordId.parse(req.params.id), recordId.parse(req.params.paymentId)];
  const body = reasonBody.parse(req.body);
  const reply = await writeOnce(req, `invoices/${id}/payments/${paymentId}/cancel`, body, 200, async (tx) => {
    await lockInvoice(tx, id);
    const payment = await tx.payment.findFirst({ where: { id: paymentId, invoiceId: id } });
    if (!payment) throw new ApiError(404, "NOT_FOUND", "Payment not found.");
    if (payment.cancelledAt) throw new ApiError(409, "WRONG_STATUS", "This payment is already cancelled.");
    await tx.payment.update({ where: { id: paymentId }, data: { cancelledAt: new Date(), cancelReason: body.reason } });
    return invoiceView(await tx.invoice.update({ where: { id }, data: { paid: { decrement: payment.amount } }, include: invoiceParts }));
  });
  res.status(reply.status).json(reply.body);
});

/** A wrong bill. Its jobs can be corrected and billed again. Tool charges next to them move to a bill of their own. */
invoicesRouter.post("/:id/cancel", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = reasonBody.parse(req.body);
  const reply = await writeOnce(req, `invoices/${id}/cancel`, body, 200, async (tx) => {
    const invoice = await lockInvoice(tx, id);
    if (!invoice.paid.isZero()) throw new ApiError(409, "BILL_HAS_PAYMENTS", "Money was received for this bill. Cancel the payments first.");
    const lines = await tx.invoiceLine.findMany({ where: { invoiceId: id, active: true }, select: { jobId: true } });
    await tx.invoiceLine.updateMany({ where: { invoiceId: id }, data: { active: false } });
    await tx.job.updateMany({ where: { id: { in: lines.map((l) => l.jobId) } }, data: { status: "APPROVED", version: { increment: 1 } } });
    const tools = await tx.invoiceTool.findMany({ where: { invoiceId: id, active: true } });
    await tx.invoiceTool.updateMany({ where: { invoiceId: id }, data: { active: false } });
    await dropNotices(tx, { invoiceId: id });
    const cancelled = invoiceView(await tx.invoice.update({ where: { id }, data: { cancelledAt: new Date(), cancelReason: body.reason }, include: invoiceParts }));
    // A bill with only tools is cancelled to drop the charge. One with jobs was wrong about the jobs.
    if (lines.length) for (const t of tools) await billTool(tx, { id: t.toolLoanId, farmerId: invoice.farmerId, collected: t.amount }, true);
    return cancelled;
  });
  res.status(reply.status).json(reply.body);
});

const oldDueBody = z.strictObject({ farmer_id: z.int().positive(), amount: decimal(9, 2), since: day.optional(), note: text(500).optional() });
/** A balance from the paper khata, so all dues are in one place. */
invoicesRouter.post("/old-dues", async (req, res) => {
  const body = oldDueBody.parse(req.body);
  const reply = await writeOnce(req, "invoices/old-dues", body, 201, async (tx) => {
    if (body.since && body.since > today()) throw new ApiError(422, "FUTURE_TIME", "The date of the due cannot be in the future.");
    if (!(await tx.farmer.findUnique({ where: { id: body.farmer_id } }))) throw new ApiError(404, "NOT_FOUND", "Farmer not found.");
    return invoiceView(await tx.invoice.create({
      data: { farmerId: body.farmer_id, total: body.amount, oldDue: true, note: body.note, ...(body.since && { createdAt: dayStart(body.since) }) }, include: invoiceParts,
    }));
  });
  res.status(reply.status).json(reply.body);
});

/** The day a farmer promised to pay, often after the crop is sold, or the moment a reminder was shared. */
invoicesRouter.patch("/:id", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ promised_on: day.optional(), reminded: z.literal(true).optional() }).refine((b) => b.promised_on || b.reminded, "Send at least one change.").parse(req.body);
  if (body.promised_on && body.promised_on < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
  const invoice = await db.$transaction(async (tx) => {
    const found = await lockInvoice(tx, id);
    if (found.paid.gte(found.total)) throw new ApiError(409, "ALREADY_PAID", "This bill is already paid.");
    await logActivity(tx, currentAuth(req).user.id, body.promised_on ? "invoices/promise" : "invoices/remind", id, body.promised_on);
    return tx.invoice.update({
      where: { id }, include: invoiceParts,
      data: { ...(body.promised_on && { promisedOn: toDate(body.promised_on) }), ...(body.reminded && { remindedAt: new Date() }) },
    });
  });
  res.json(invoiceView(invoice));
});
