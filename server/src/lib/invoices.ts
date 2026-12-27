import { Prisma, type Invoice } from "../generated/prisma/client.js";
import { fromDate } from "./input.js";
import { returnDay, settle } from "./tools.js";

export const invoiceParts = {
  farmer: { select: { id: true, name: true, phone: true, village: true, userId: true } },
  lines: { orderBy: { jobId: "asc" }, include: { job: { select: { bookingId: true, meterStart: true, meterEnd: true, earlierHours: true, approvedIdleHours: true, actualAcres: true, finishedAt: true } } } },
  tools: { orderBy: { id: "asc" }, include: { loan: { include: { tool: true } } } },
  payments: { where: { cancelledAt: null }, orderBy: { id: "asc" }, include: { receivedBy: { select: { name: true } } } },
} satisfies Prisma.InvoiceInclude;
type Row = Prisma.InvoiceGetPayload<{ include: typeof invoiceParts }>;
export const money = (d: Prisma.Decimal | null | undefined) => (d ?? new Prisma.Decimal(0)).toFixed(2);

export const invoiceView = (i: Row) => ({
  id: i.id,
  farmer: { id: i.farmer.id, name: i.farmer.name, phone: i.farmer.phone, village: i.farmer.village, has_account: i.farmer.userId !== null },
  created_at: i.createdAt.toISOString(),
  total: money(i.total),
  paid: money(i.paid),
  balance: money(i.total.minus(i.paid)),
  old_due: i.oldDue,
  note: i.note,
  cancel_reason: i.cancelReason,
  status: i.cancelledAt ? "cancelled" : i.paid.gte(i.total) ? "paid" : i.paid.isZero() ? "unpaid" : "partial",
  promised_on: i.promisedOn && fromDate(i.promisedOn),
  reminded_at: i.remindedAt?.toISOString() ?? null,
  lines: i.lines.map((l) => ({
    job_id: l.jobId, booking_id: l.job.bookingId, service: l.service.toLowerCase(), basis: l.basis.toLowerCase(),
    quantity: money(l.quantity), rate: money(l.rate), amount: money(l.amount), done_at: l.job.finishedAt?.toISOString() ?? null,
    meter_start: money(l.job.meterStart), meter_end: money(l.job.meterEnd), earlier_hours: money(l.job.earlierHours), idle_hours: money(l.job.approvedIdleHours), acres: money(l.job.actualAcres),
  })),
  tools: i.tools.map(({ loan, amount }) => {
    const { days, lateDays, hire, lateCharge } = settle(loan, loan.damage ?? new Prisma.Decimal(0), returnDay(loan) ?? undefined);
    return {
      loan_id: loan.id, code: loan.tool.code, kind: loan.tool.kind.toLowerCase(), returned_at: loan.returnedAt?.toISOString() ?? null,
      days, day_rate: money(loan.dayRate), hire: money(hire), late_days: lateDays, late_rate: money(loan.lateRate), late_charge: money(lateCharge),
      extra_damage: money(amount.minus(hire).minus(lateCharge)), amount: money(amount), // damage above the deposit
    };
  }),
  payments: i.payments.map((p) => ({ id: p.id, amount: money(p.amount), method: p.method.toLowerCase(), reference: p.reference, received_at: p.receivedAt.toISOString(), received_by: p.receivedBy.name })),
});

/** What an operator needs to collect money, without the rest of the bill. */
export const billSummary = (i: Pick<Invoice, "id" | "total" | "paid">) => ({ id: i.id, total: money(i.total), paid: money(i.paid), balance: money(i.total.minus(i.paid)) });
