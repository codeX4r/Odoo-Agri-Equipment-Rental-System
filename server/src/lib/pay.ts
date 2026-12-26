import { Prisma, type Job, type JobPart } from "../generated/prisma/client.js";

/** Work that counts for pay and for income: the farmer agreed or the manager settled it. Stopped work earned nothing, but its hours are paid. */
export const DONE = { status: { in: ["APPROVED", "INVOICED", "STOPPED"] } } satisfies Prisma.JobWhereInput;
/** Operators are paid for every hour on the meter, also when the machine was stuck. Driving there is not on the meter. */
export const paidHours = (j: Pick<Job, "meterStart" | "meterEnd" | "earlierHours">) => j.meterEnd!.minus(j.meterStart).plus(j.earlierHours);
type Worked = Pick<Job, "equipmentId" | "meterStart" | "meterEnd" | "earlierHours"> & { earlierParts: Pick<JobPart, "equipmentId" | "meterStart" | "meterEnd">[] };
/** The hours each machine worked on a job. Usually one machine, more when one broke down on the way. */
export function machineShares(job: Worked) {
  const parts = [...job.earlierParts, job].map((p) => ({ equipmentId: p.equipmentId, hours: p.meterEnd!.minus(p.meterStart) }));
  const all = paidHours(job);
  // Without any hours on the meter the machine that finished the job counts.
  return parts.map((p, i) => ({ ...p, share: all.isZero() ? new Prisma.Decimal(i === parts.length - 1 ? 1 : 0) : p.hours.div(all) }));
}
export const add = (values: Prisma.Decimal[]) => values.reduce((sum, v) => sum.plus(v), new Prisma.Decimal(0));
