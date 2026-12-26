import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { env } from "../env.js";
import { logActivity } from "../lib/activity.js";
import { takePayment } from "../lib/billing.js";
import { ApiError } from "../lib/errors.js";
import { createOrder, paymentNumber } from "../lib/gateway.js";
import { decimal } from "../lib/input.js";
import { invoiceParts, invoiceView, money } from "../lib/invoices.js";
import { currentAuth, requireRole } from "../lib/session.js";

/** A farmer pays an own bill online, in test mode. First an order, then the proof that it was paid. */
export const myPaymentsRouter = Router();
myPaymentsRouter.use(requireRole("FARMER"));
myPaymentsRouter.use((_req, _res, next) => {
  if (!env.TEST_PAYMENTS) throw new ApiError(503, "PAYMENTS_OFF", "Online payment is off. Pay the operator or at our office.");
  next();
});

const orderBody = z.strictObject({ invoice_id: z.int().positive().max(2147483647), amount: decimal(9, 2) });
myPaymentsRouter.post("/", async (req, res) => {
  const { invoice_id, amount } = orderBody.parse(req.body);
  if (Number(amount) < 1) throw new ApiError(422, "TOO_LITTLE", "Pay at least ₹1.");
  const invoice = await db.invoice.findFirst({ where: { id: invoice_id, farmer: { userId: currentAuth(req).user.id } } });
  if (!invoice) throw new ApiError(404, "NOT_FOUND", "Bill not found.");
  if (invoice.cancelledAt) throw new ApiError(409, "BILL_CANCELLED", "This bill is cancelled.");
  const balance = invoice.total.minus(invoice.paid);
  if (balance.lt(amount)) throw new ApiError(422, "TOO_MUCH", `Only ₹${balance.toFixed(2)} is left to pay.`, { balance: balance.toFixed(2) });
  const order = await db.onlineOrder.create({ data: { id: await createOrder(amount, `INV-${invoice_id}`), invoiceId: invoice_id, amount } });
  res.status(201).json({ order_id: order.id, invoice_id, amount: money(order.amount), razorpay_key: env.RAZORPAY?.keyId ?? null });
});

const proofBody = z.strictObject({ payment_id: z.string().max(100).optional(), signature: z.string().max(200).optional() });
/** Safe to repeat: an order is counted once. */
myPaymentsRouter.post("/:order/confirm", async (req, res) => {
  const id = z.string().max(100).parse(req.params.order);
  const proof = proofBody.parse(req.body);
  const userId = currentAuth(req).user.id;
  const invoice = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM online_orders WHERE id = ${id} FOR UPDATE`;
    const order = await tx.onlineOrder.findFirst({ where: { id, invoice: { farmer: { userId } } } });
    if (!order) throw new ApiError(404, "NOT_FOUND", "Payment not found.");
    if (order.paidAt) return tx.invoice.findUniqueOrThrow({ where: { id: order.invoiceId }, include: invoiceParts });
    const reference = paymentNumber(id, proof);
    await tx.onlineOrder.update({ where: { id }, data: { paidAt: new Date() } });
    await logActivity(tx, userId, "me/payments", order.invoiceId, `₹${money(order.amount)}`);
    return takePayment(tx, order.invoiceId, { amount: money(order.amount), method: "ONLINE", reference }, userId);
  });
  res.json(invoiceView(invoice));
});
