import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { BookingStatus, Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { checkSnapshot } from "../lib/offline.js";
import { day, dayEnd, dayStart, quantity, pageQuery, paged, id as recordId, text, toDate } from "../lib/input.js";
import { billSummary } from "../lib/invoices.js";
import { dropNotices } from "../lib/notices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { isBroken } from "../lib/pauses.js";
import { FIELD_WORK, bookingParts, bookingView, jobParts, jobView, lockBooking, meteredMachine, saveMeter, visibleTo } from "../lib/work.js";

/** Finding bookings and starting work. dispatch.ts creates and schedules them. */
export const bookingsRouter = Router();

const listQuery = z.object({
  date: day.optional(),
  from: day.optional(), // first and last day of a period
  to: day.optional(),
  search: text.optional(), // farmer, village or booking number
  newest: z.literal("true").optional(),
  late: z.literal("true").optional(), // the planned time is over and nobody started
  status: z.enum(["queued", "scheduled", "in_progress", "completed", "cancelled"])
    .transform((s) => s.toUpperCase() as BookingStatus).optional(),
  operator_id: recordId.optional(),
  equipment_id: recordId.optional(),
  ...pageQuery.shape,
});

bookingsRouter.get("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { date, from, to, search, newest, late, status, operator_id, equipment_id, cursor, limit } = listQuery.parse(req.query);
  const filters: Prisma.BookingWhereInput[] = [visibleTo(currentAuth(req).user)]; // the filters below can only narrow this
  if (status) filters.push({ status });
  if (operator_id) filters.push({ slots: { some: { active: true, resource: { operatorId: operator_id } } } });
  if (equipment_id) filters.push({ slots: { some: { active: true, resource: { equipmentId: equipment_id } } } });
  if (date) {
    filters.push({ OR: [{ startAt: { gte: dayStart(date), lt: dayEnd(date) } }, { startAt: null, requestedDate: toDate(date) }] });
  }
  if (late) filters.push({ status: "SCHEDULED", endAt: { lt: new Date() } });
  if (from || to) filters.push({ startAt: { ...(from && { gte: dayStart(from) }), ...(to && { lt: dayEnd(to) }) } });
  if (search) {
    const contains = { contains: search, mode: "insensitive" } as const;
    const number = /^(?:bk-?)?(\d{1,9})$/i.exec(search)?.[1];
    filters.push({ OR: [{ field: { farmer: { OR: [{ name: contains }, { village: contains }] } } }, ...(number ? [{ id: Number(number) }] : [])] });
  }
  const rows = await db.booking.findMany({
    where: { AND: filters },
    include: bookingParts,
    orderBy: newest ? { id: "desc" } : [{ receivedAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  if (req.query.field_work === "1" && currentAuth(req).user.role === "OPERATOR") {
    const jobs = await db.job.findMany({ where: { bookingId: { in: rows.map((b) => b.id) }, booking: visibleTo(currentAuth(req).user) }, include: jobParts });
    const broken = await db.maintenanceTicket.findMany({
      where: { kind: "breakdown", status: { not: "fixed" }, machine_code: { in: rows.map((b) => meteredMachine(b)?.code ?? "") } },
      select: { machine_code: true },
    });
    return res.json(paged(rows, limit, (b) => {
      const job = jobs.find((j) => j.bookingId === b.id);
      return { booking: bookingView(b), job: job ? jobView(job) : null, bill: null,
        broken: broken.some((ticket) => ticket.machine_code === meteredMachine(b)?.code) };
    }));
  }
  res.json(paged(rows, limit, bookingView));
});

/** Everything the phone needs to do the job without a connection. */
bookingsRouter.get("/:id/work", requireRole(...FIELD_WORK), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const found = await db.booking.findFirst({
    where: { id, ...visibleTo(currentAuth(req).user) },
    include: { ...bookingParts, job: { include: { ...jobParts, invoiceLines: { where: { active: true }, include: { invoice: true } } } } },
  });
  if (!found) throw new ApiError(404, "NOT_FOUND", "Booking not found.");
  const bill = found.job?.invoiceLines[0]?.invoice;
  const machine = meteredMachine(found);
  const broken = !!machine && (await isBroken(db, machine.code)); // the manager knows, and the work waits
  res.json({ booking: bookingView(found), broken, job: found.job && jobView(found.job), bill: bill ? billSummary(bill) : null });
});

/** A machine is rarely moved a whole day without a job, so a bigger jump is usually a wrong digit. */
const JUMP_HOURS = 24;
const startBody = z.strictObject({ meter_start: quantity(7), checked: z.boolean().default(false) });

bookingsRouter.post("/:id/jobs", requireRole(...FIELD_WORK), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = startBody.parse(req.body);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const booking = await lockBooking(tx, user, id);
    return once(tx, req, `bookings/${id}/jobs`, body, 201, async () => {
      await checkSnapshot(tx, req, id);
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
      if (!body.checked && machine.meterHours?.plus(JUMP_HOURS).lt(body.meter_start)) {
        const last = machine.meterHours.toFixed(2);
        throw new ApiError(422, "METER_JUMP", `The last reading for ${machine.code} was ${last}. Check the meter again.`, { last_reading: last });
      }
      await saveMeter(tx, machineId, body.meter_start);
      await tx.booking.update({ where: { id }, data: { status: "IN_PROGRESS" } });
      await dropNotices(tx, { bookingId: id });
      return jobView(await tx.job.create({
        data: { bookingId: id, equipmentId: machineId, meterStart: body.meter_start, startedById: user.id },
        include: jobParts,
      }));
    });
  });
  res.status(reply.status).json(reply.body);
});
