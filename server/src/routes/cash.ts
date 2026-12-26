import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { add } from "../lib/pay.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, OFFICE } from "../lib/work.js";

/** Cash that operators collected in the field and still carry. */
export const cashRouter = Router();
const carried = { method: "CASH", cancelledAt: null, handoverId: null } satisfies Prisma.PaymentWhereInput;

cashRouter.get("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { user } = currentAuth(req);
  const mine = user.role === "OPERATOR" ? user.id : undefined;
  const [operators, handovers] = await Promise.all([
    db.user.findMany({
      where: { role: "OPERATOR", id: mine, payments: { some: carried } }, orderBy: { id: "asc" },
      select: { id: true, name: true, payments: { where: carried, orderBy: { id: "asc" }, include: { invoice: { select: { farmer: { select: { name: true } } } } } } },
    }),
    db.cashHandover.findMany({ where: { operatorId: mine }, orderBy: { id: "desc" }, take: 20, include: { operator: { select: { name: true } }, receivedBy: { select: { name: true } } } }),
  ]);
  res.json({
    items: operators.map((o) => ({
      id: o.id, name: o.name, amount: add(o.payments.map((p) => p.amount)).toFixed(2),
      payments: o.payments.map((p) => ({ id: p.id, invoice_id: p.invoiceId, farmer: p.invoice.farmer.name, amount: p.amount.toFixed(2), received_at: p.receivedAt.toISOString() })),
    })),
    handovers: handovers.map((h) => ({ id: h.id, operator: h.operator.name, amount: h.amount.toFixed(2), received_by: h.receivedBy.name, received_at: h.receivedAt.toISOString() })),
  });
});

cashRouter.post("/", requireRole(...OFFICE), async (req, res) => {
  // `amount` is the cash that was counted. It must match, so money collected a moment ago is not marked as handed over.
  const body = z.strictObject({ operator_id: z.int().positive(), amount: z.string().max(20) }).parse(req.body);
  const reply = await writeOnce(req, "cash", body, 201, async (tx, userId) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${body.operator_id} FOR NO KEY UPDATE`;
    const payments = await tx.payment.findMany({ where: { ...carried, receivedById: body.operator_id, receivedBy: { role: "OPERATOR" } }, select: { id: true, amount: true } });
    if (!payments.length) throw new ApiError(409, "NO_CASH", "This operator carries no cash.");
    const amount = add(payments.map((p) => p.amount));
    if (amount.toFixed(2) !== body.amount) throw new ApiError(409, "AMOUNT_CHANGED", `The amount is now ₹${amount.toFixed(2)}. Count again.`);
    const handover = await tx.cashHandover.create({ data: { operatorId: body.operator_id, amount, receivedById: userId } });
    await tx.payment.updateMany({ where: { id: { in: payments.map((p) => p.id) } }, data: { handoverId: handover.id } });
    return { id: handover.id, amount: amount.toFixed(2) };
  });
  res.status(reply.status).json(reply.body);
});
