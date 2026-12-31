import type { Request } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";
import { currentAuth } from "./session.js";
import { bookingView, lockBooking } from "./work.js";

/** Only for queued writes. Called inside once(), so a committed retry wins over a changed version. */
export async function checkSnapshot(tx: Prisma.TransactionClient, req: Request, bookingId: number, equipmentId?: number) {
  const sent = req.get("X-Work-Snapshot");
  if (sent === undefined) return;
  const { user } = currentAuth(req);
  if (user.role !== "OPERATOR" || req.get("X-Operator-Id") !== String(user.id)) {
    throw new ApiError(403, "ACCOUNT_CHANGED", "Sign in as the operator who saved this work.");
  }
  const booking = await lockBooking(tx, user, bookingId);
  const ids = booking.slots.flatMap(({ resource }) => resource.equipmentId ? [resource.equipmentId] : []);
  if (!ids.length) throw new ApiError(409, "NO_MACHINE", "No machine assigned.");
  const machines = await tx.$queryRaw<{ id: number; code: string; in_use: boolean; meter_hours: Prisma.Decimal | null }[]>`
    SELECT id, code, in_use, meter_hours FROM equipment WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
  const b = bookingView(booking);
  const meter = machines.find((m) => m.id === b.meter?.equipment_id);
  const job = await tx.job.findUnique({ where: { bookingId }, select: { id: true, version: true } });
  const expected = [b.id, b.start_at, b.end_at, b.resource_ids.sort((a, b) => a - b), b.field.id, b.field.area_acres, b.status,
    job?.id ?? null, job?.version ?? null, meter?.meter_hours?.toFixed(2) ?? null];
  if (sent !== JSON.stringify(expected) || (equipmentId && equipmentId !== meter?.id)) {
    throw new ApiError(409, "WORK_CHANGED", "The booking, assignment, meter or job changed. Check with the manager.");
  }
  if (machines.some((m) => !m.in_use) || await tx.maintenanceTicket.findFirst({
    where: { machine_code: { in: machines.map((m) => m.code) }, status: { not: "fixed" } }, select: { id: true },
  })) throw new ApiError(409, "MACHINE_UNAVAILABLE", "A machine is unavailable. Call the manager.");
}
