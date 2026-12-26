import { Prisma, type ToolLoan } from "../generated/prisma/client.js";
import { fromDate, today } from "./input.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const zero = new Prisma.Decimal(0);

/**
 * What a returned tool costs. Late days are charged on their own. Only damage comes out of the deposit,
 * and damage above the deposit is collected.
 */
export function settle(loan: ToolLoan, damage: Prisma.Decimal, returnedOn = today()) {
  const days = daysBetween(fromDate(loan.outOn), fromDate(loan.dueOn));
  const lateDays = Math.max(0, daysBetween(fromDate(loan.dueOn), returnedOn));
  const hire = loan.dayRate.times(days);
  const lateCharge = loan.lateRate.times(lateDays);
  return {
    days, lateDays, hire, lateCharge,
    refund: Prisma.Decimal.max(zero, loan.deposit.minus(damage)),
    collected: hire.plus(lateCharge).plus(Prisma.Decimal.max(zero, damage.minus(loan.deposit))),
  };
}

export const returnDay = (l: ToolLoan) => l.returnedAt?.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) ?? null;

export const loanParts = { tool: true, farmer: { select: { id: true, name: true, phone: true, village: true } }, charges: { where: { active: true }, select: { invoiceId: true } } } satisfies Prisma.ToolLoanInclude;
export function loanView(l: Prisma.ToolLoanGetPayload<{ include: typeof loanParts }>) {
  const returned = returnDay(l);
  const now = settle(l, l.damage ?? zero, returned ?? today());
  return {
    id: l.id,
    tool: { id: l.tool.id, code: l.tool.code, kind: l.tool.kind.toLowerCase() },
    farmer: l.farmer,
    out_on: fromDate(l.outOn),
    due_on: fromDate(l.dueOn),
    returned_on: returned,
    days: now.days,
    late_days: now.lateDays,
    status: returned ? "returned" : now.lateDays > 0 ? "overdue" : fromDate(l.dueOn) === today() ? "due_today" : "out",
    condition_out: l.conditionOut,
    condition_in: l.conditionIn,
    late_rate: l.lateRate.toFixed(2),
    deposit: l.deposit.toFixed(2),
    hire: (l.hire ?? now.hire).toFixed(2),
    late_charge: (l.lateCharge ?? now.lateCharge).toFixed(2),
    damage: (l.damage ?? zero).toFixed(2),
    refund: (l.refund ?? now.refund).toFixed(2),
    collected: (l.collected ?? now.collected).toFixed(2),
    invoice_id: l.charges[0]?.invoiceId ?? null,
  };
}
