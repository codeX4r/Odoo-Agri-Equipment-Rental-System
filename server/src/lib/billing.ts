import { Prisma, type PaymentMethod } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";
import { invoiceParts } from "./invoices.js";
import { dropNotices, notify } from "./notices.js";
import { billedQuantity } from "./work.js";

/** Bills approved jobs of one farmer. Used by the office and when an operator collects money in the field. */
export async function makeBill(tx: Prisma.TransactionClient, jobIds: number[]) {
  const ids = [...new Set(jobIds)].sort((a, b) => a - b);
  // The same lock every other change to a job takes.
  await tx.$queryRaw`SELECT b.id FROM bookings b JOIN jobs j ON j.booking_id = b.id WHERE j.id IN (${Prisma.join(ids)}) ORDER BY b.id FOR UPDATE OF b`;
  const jobs = await tx.job.findMany({ where: { id: { in: ids } }, include: { booking: { include: { field: true } } }, orderBy: { id: "asc" } });
  if (jobs.length !== ids.length) throw new ApiError(404, "NOT_FOUND", "Job not found.");
  const blocked = jobs.find((j) => j.status !== "APPROVED");
  if (blocked) {
    throw new ApiError(409, "WRONG_STATUS", blocked.status === "INVOICED" ? `J-${blocked.id} is already billed.` : `J-${blocked.id} is not approved yet.`, { job_id: blocked.id });
  }
  const farmerId = jobs[0]!.booking.field.farmerId;
  if (jobs.some((j) => j.booking.field.farmerId !== farmerId)) throw new ApiError(422, "MANY_FARMERS", "One bill can only be for one farmer.");
  const lines = jobs.map((job) => {
    const { service, basis, rate } = job.booking;
    const quantity = billedQuantity(job)!;
    return { jobId: job.id, service, basis, rate, quantity, amount: quantity.times(rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP) };
  });
  const total = lines.reduce((sum, l) => sum.plus(l.amount), new Prisma.Decimal(0));
  const invoice = await tx.invoice.create({ data: { farmerId, total, lines: { create: lines } }, include: invoiceParts });
  await tx.job.updateMany({ where: { id: { in: ids } }, data: { status: "INVOICED", version: { increment: 1 } } });
  await notify(tx, "BILL", farmerId, { invoiceId: invoice.id });
  return invoice;
}

/**
 * Puts what a returned tool cost on a bill. When the farmer pays later it joins their newest unpaid bill,
 * so they get one bill for everything. Money paid on the spot gets a bill of its own.
 */
export async function billTool(tx: Prisma.TransactionClient, loan: { id: number; farmerId: number; collected: Prisma.Decimal }, join: boolean) {
  const tools = { create: { toolLoanId: loan.id, amount: loan.collected } };
  const open = { farmerId: loan.farmerId, oldDue: false, cancelledAt: null, paid: { lt: tx.invoice.fields.total } } satisfies Prisma.InvoiceWhereInput;
  let bill = null;
  if (join) {
    // Locked first, so a payment or a cancellation at the same moment is seen by the search.
    await tx.$queryRaw`SELECT id FROM invoices WHERE farmer_id = ${loan.farmerId} AND cancelled_at IS NULL AND paid < total ORDER BY id FOR UPDATE`;
    bill = await tx.invoice.findFirst({ where: open, orderBy: { id: "desc" }, select: { id: true } });
  }
  const invoice = bill
    ? await tx.invoice.update({ where: { id: bill.id }, data: { total: { increment: loan.collected }, tools } })
    : await tx.invoice.create({ data: { farmerId: loan.farmerId, total: loan.collected, tools } });
  await notify(tx, "BILL", loan.farmerId, { invoiceId: invoice.id });
  return invoice;
}

/** Every change to a bill starts here. */
export async function lockInvoice(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${id} FOR UPDATE`;
  const invoice = await tx.invoice.findUnique({ where: { id } });
  if (!invoice) throw new ApiError(404, "NOT_FOUND", "Bill not found.");
  if (invoice.cancelledAt) throw new ApiError(409, "BILL_CANCELLED", "This bill is cancelled.");
  return invoice;
}

export type NewPayment = { amount: string; method: PaymentMethod; reference?: string | undefined };
export async function takePayment(tx: Prisma.TransactionClient, id: number, payment: NewPayment, userId: number) {
  const invoice = await lockInvoice(tx, id);
  const balance = invoice.total.minus(invoice.paid);
  if (balance.lt(payment.amount)) throw new ApiError(422, "TOO_MUCH", `Only ₹${balance.toFixed(2)} is left to pay.`, { balance: balance.toFixed(2) });
  const reference = payment.method === "ONLINE" ? payment.reference : payment.reference?.toUpperCase();
  if (reference && (await tx.payment.findFirst({ where: { reference, cancelledAt: null } }))) {
    throw new ApiError(409, "REFERENCE_USED", "This payment reference is already recorded.");
  }
  await tx.payment.create({ data: { invoiceId: id, amount: payment.amount, method: payment.method, reference, receivedById: userId } });
  if (balance.equals(payment.amount)) await dropNotices(tx, { invoiceId: id }); // a paid bill needs no reminder
  return tx.invoice.update({ where: { id }, data: { paid: { increment: payment.amount } }, include: invoiceParts });
}
