import { Prisma, type Job } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";

type Tx = Prisma.TransactionClient;
const HOUR = 3_600_000;

/** A machine with an open breakdown. Its work goes on when it is repaired or changed for another one. */
export const isBroken = async (tx: Tx, code: string) =>
  !!(await tx.maintenanceTicket.findFirst({ where: { machine_code: code, kind: "breakdown", status: { not: "fixed" } }, select: { id: true } }));

/** Ends the open pause, if there is one. Without `hours` the clock decides. */
export async function endPause(tx: Tx, job: Pick<Job, "id" | "startedAt">, userId: number, hours?: string) {
  const open = await tx.jobPause.findFirst({ where: { jobId: job.id, endedAt: null } });
  if (!open) return false;
  const now = Date.now();
  if (hours) {
    // Like the meter: a job may be entered later the same day, so 24 hours always pass.
    const most = Math.max(24, Math.ceil((now - job.startedAt.getTime()) / HOUR));
    const { _sum } = await tx.jobPause.aggregate({ where: { jobId: job.id }, _sum: { hours: true } });
    if (new Prisma.Decimal(hours).plus(_sum.hours ?? 0).gt(most)) {
      throw new ApiError(422, "PAUSE_TOO_LONG", `The lost hours of this job cannot be more than ${most}.`, { highest_hours: String(most) });
    }
  }
  await tx.jobPause.update({ where: { id: open.id }, data: { endedAt: new Date(now), endedById: userId, hours: hours ?? ((now - open.startedAt.getTime()) / HOUR).toFixed(2) } });
  return true;
}
