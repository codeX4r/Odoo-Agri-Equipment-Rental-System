import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { BookingStatus, Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { day, dayEnd, dayStart, quantity, pageQuery, paged, id as recordId, toDate } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, bookingParts, bookingView, jobParts, jobView, lockBooking, meteredMachine, visibleTo } from "../lib/work.js";

/** Assigned work. Creating and scheduling bookings belongs to dispatch, which is not built yet. */
export const bookingsRouter = Router();

const listQuery = z.object({
  date: day.optional(),
  status: z.enum(["queued", "scheduled", "in_progress", "completed", "cancelled"])
    .transform((s) => s.toUpperCase() as BookingStatus).optional(),
  operator_id: recordId.optional(),
  ...pageQuery.shape,
});

bookingsRouter.get("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { date, status, operator_id, cursor, limit } = listQuery.parse(req.query);
  const filters: Prisma.BookingWhereInput[] = [visibleTo(currentAuth(req).user)]; // the filters below can only narrow this
  if (status) filters.push({ status });
  if (operator_id) filters.push({ slots: { some: { active: true, resource: { operatorId: operator_id } } } });
  if (date) {
    filters.push({ OR: [{ startAt: { gte: dayStart(date), lt: dayEnd(date) } }, { startAt: null, requestedDate: toDate(date) }] });
  }
  const rows = await db.booking.findMany({
    where: { AND: filters },
    include: bookingParts,
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  res.json(paged(rows, limit, bookingView));
});

/** Everything the phone needs to do the job without a connection. */
bookingsRouter.get("/:id/work", requireRole(...FIELD_WORK), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const found = await db.booking.findFirst({
    where: { id, ...visibleTo(currentAuth(req).user) },
    include: { ...bookingParts, job: { include: jobParts } },
  });
  if (!found) throw new ApiError(404, "NOT_FOUND", "Booking not found.");
  res.json({ booking: bookingView(found), job: found.job && jobView(found.job) });
});

const startBody = z.strictObject({ meter_start: quantity(7) });

bookingsRouter.post("/:id/jobs", requireRole(...FIELD_WORK), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = startBody.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, user, id);
    return once(tx, req, `bookings/${id}/jobs`, body, 201, async () => {
      if (booking.status !== "SCHEDULED") {
        throw new ApiError(409, "WRONG_STATUS", "Only scheduled work can be started.", { status: booking.status.toLowerCase() });
      }
      const machineId = meteredMachine(booking)?.id;
      if (!machineId) throw new ApiError(409, "NO_MACHINE", "No machine with an hour meter is assigned. Call the manager.");
      await tx.$queryRaw`SELECT id FROM equipment WHERE id = ${machineId} FOR UPDATE`;
      const machine = await tx.equipment.findUniqueOrThrow({ where: { id: machineId } });
      const running = await tx.job.findFirst({ where: { equipmentId: machineId, status: "RUNNING" } });
      if (running) {
        throw new ApiError(409, "MACHINE_IN_USE", `${machine.code} is still running another job.`);
      }
      if (machine.meterHours?.gt(body.meter_start)) {
        const last = machine.meterHours.toFixed(2);
        throw new ApiError(422, "METER_TOO_LOW", `The last reading for ${machine.code} was ${last}.`, { last_reading: last });
      }
      await tx.equipment.update({ where: { id: machineId }, data: { meterHours: body.meter_start } });
      await tx.booking.update({ where: { id }, data: { status: "IN_PROGRESS" } });
      return jobView(await tx.job.create({
        data: { bookingId: id, equipmentId: machineId, meterStart: body.meter_start, startedById: user.id },
        include: jobParts,
      }));
    });
  });
  res.status(reply.status).json(reply.body);
});
