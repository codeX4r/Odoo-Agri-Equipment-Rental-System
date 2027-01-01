import { Router, type Request } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { env } from "../env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { queuePlaces } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { recentHarvest } from "../lib/follow-ups.js";
import { writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { invoiceParts, invoiceView } from "../lib/invoices.js";
import { day, fromDate, id as recordId, toDate, today } from "../lib/input.js";
import { priceFor } from "../lib/prices.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { loanParts, loanView } from "../lib/tools.js";
import { bookingParts, bookingView, jobParts, jobView } from "../lib/work.js";
import { chooseTimes, priceView } from "./choose-times.js";
import { cancelBooking } from "./dispatch.js";
import { machineViews } from "./equipment.js";
import { isOpen, lockRequest } from "./requests.js";

/** Everything the signed-in farmer has with Dharti. The record comes from the session, never from the request. */
export const myRentalsRouter = Router();
myRentalsRouter.use(requireRole("FARMER"));

async function me(req: Request) {
  const farmer = await db.farmer.findUnique({ where: { userId: currentAuth(req).user.id }, include: { district: true } });
  if (!farmer) throw new ApiError(404, "PROFILE_MISSING", "Add your phone number and village first.");
  return farmer;
}
const requestView = (r: { id: number; machine: string | null; wantedDate: Date | null; receivedAt: Date }) => ({
  id: r.id, machine: r.machine, wanted_date: r.wantedDate && fromDate(r.wantedDate), received_at: r.receivedAt.toISOString(),
});

const harvestParts = { harvest: { include: { field: true, job: { select: { actualAcres: true, finishedAt: true } } } } } satisfies Prisma.FollowUpInclude;
/** Finished harvests without a straw reaper. One the farmer already asked us to arrange is not offered again. */
async function harvestsOf(farmerId: number) {
  const rows = await db.followUp.findMany({
    where: { ...recentHarvest(), status: { in: ["OPEN", "CALLBACK"] }, harvest: { field: { farmerId, requests: { none: { ...isOpen, machine: "straw_reaper" } } } } },
    include: harvestParts, orderBy: { id: "desc" }, take: 10,
  });
  return Promise.all(rows.map(async ({ id, createdAt, harvest: { field, job } }) => {
    const acres = job?.actualAcres?.gt(0) ? job.actualAcres : field.areaAcres;
    return {
      id, field: { id: field.id, name: field.name, crop: field.crop }, harvested_at: (job?.finishedAt ?? createdAt).toISOString(),
      acres: acres.toFixed(2), ...priceView(await priceFor(db, "STRAW_REAPER", "ACRE", acres), acres),
    };
  }));
}

myRentalsRouter.get("/", async (req, res) => {
  const farmer = await me(req);
  const [requests, bookings, invoices, tools, harvests] = await Promise.all([
    // Only ones sent from this account. The phone alone does not prove who asked.
    db.request.findMany({ where: { ...isOpen, field: { farmerId: farmer.id } }, orderBy: { id: "desc" }, take: 20 }),
    db.booking.findMany({ where: { field: { farmerId: farmer.id } }, include: { ...bookingParts, job: { include: jobParts } }, orderBy: { id: "desc" }, take: 50 }),
    db.invoice.findMany({ where: { farmerId: farmer.id, cancelledAt: null }, include: invoiceParts, orderBy: { id: "desc" }, take: 50 }),
    db.toolLoan.findMany({ where: { farmerId: farmer.id, returnedAt: null }, include: loanParts, orderBy: { dueOn: "asc" } }),
    harvestsOf(farmer.id),
  ]);
  const places = await queuePlaces(db, bookings, 10);
  res.json({
    requests: requests.map(requestView),
    bookings: bookings.map((b) => ({
      booking: bookingView(b),
      job: b.job && jobView(b.job),
      queue_place: places.get(b.id)?.place ?? null,
      ahead: places.get(b.id)?.ahead ?? [],
    })),
    invoices: invoices.map(invoiceView),
    tools: tools.map(loanView),
    harvests,
    online_payment: env.TEST_PAYMENTS,
  });
});

const body = z.strictObject({
  expected_field: z.strictObject({ crop: z.string(), area_acres: z.string() }).optional(),
  field_id: z.int().positive().max(2147483647),
  machine: z.enum(["tractor", "rotavator", "seed_drill", "harvester", "straw_reaper", "tool"]),
  wanted_date: day,
  note: text(500).optional(),
});
myRentalsRouter.post("/requests", async (req, res) => {
  const b = body.parse(req.body);
  const farmer = await me(req);
  const reply = await writeOnce(req, "me/requests", b, 201, async (tx) => {
    if (b.wanted_date < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
    if (b.expected_field) await tx.$queryRaw`SELECT id FROM fields WHERE id = ${b.field_id} FOR SHARE`;
    const field = await tx.field.findFirst({ where: { id: b.field_id, farmerId: farmer.id } });
    if (!field) throw new ApiError(404, "NOT_FOUND", "Field not found.");
    if (b.expected_field && (field.crop !== b.expected_field.crop || field.areaAcres.toFixed(2) !== b.expected_field.area_acres))
      throw new ApiError(409, "STALE_VERSION", "Field size or crop changed. Review your request.");
    if ((await tx.request.count({ where: { ...isOpen, field: { farmerId: farmer.id } } })) >= 10) {
      throw new ApiError(409, "TOO_MANY_REQUESTS", "You already have 10 open requests. We will call you soon.");
    }
    return requestView(await tx.request.create({
      data: {
        channel: "WEBSITE", phone: farmer.phone, name: farmer.name, village: farmer.village, district: farmer.district.name, machine: b.machine,
        crop: field.crop, inputArea: field.inputArea, unit: field.unit, fieldId: field.id, wantedDate: toDate(b.wanted_date), note: b.note,
      },
    }));
  });
  res.status(reply.status).json(reply.body);
});

myRentalsRouter.post("/requests/:id/cancel", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const farmer = await me(req);
  const reply = await writeOnce(req, `me/requests/${id}/cancel`, {}, 200, async (tx) => {
    if (!(await tx.request.findFirst({ where: { id, field: { farmerId: farmer.id } } }))) throw new ApiError(404, "NOT_FOUND", "Request not found.");
    const { status } = await lockRequest(tx, id);
    if (status !== "NEW" && status !== "CALLBACK") throw new ApiError(409, "WRONG_STATUS", "This request is already answered. Please call us.");
    return requestView(await tx.request.update({ where: { id }, data: { status: "CLOSED", closeReason: "Cancelled by the farmer" } }));
  });
  res.status(reply.status).json(reply.body);
});

/** The farmer does not want a straw reaper after this harvest. The office sees the answer. */
myRentalsRouter.post("/harvests/:id/decline", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const farmer = await me(req);
  const reply = await writeOnce(req, `me/harvests/${id}/decline`, {}, 200, async (tx) => {
    const own = { id, harvest: { field: { farmerId: farmer.id } } };
    const { count } = await tx.followUp.updateMany({ where: { ...own, status: { not: "BOOKED" } }, data: { status: "DECLINED" } });
    if (count) return { id, status: "declined" };
    if (await tx.followUp.findFirst({ where: own })) throw new ApiError(409, "WRONG_STATUS", "A straw reaper is already booked.");
    throw new ApiError(404, "NOT_FOUND", "Harvest not found.");
  });
  res.status(reply.status).json(reply.body);
});

/** Every machine for hire and whether it is available right now. Never says who has it or what is broken. */
myRentalsRouter.get("/machines", async (_req, res) => {
  const now = new Date().toISOString();
  const machines = await machineViews(db, { inUse: true });
  res.json({
    items: machines.map((m) => {
      const status = m.status === "available" && m.busy_until ? "booked" : m.status;
      const back = status === "breakdown" || status === "in_repair" ? m.ready_at : m.busy_until;
      return { name: m.code, kind: m.kind, available: status === "available", status, free_from: back && back > now ? back : null };
    }),
  });
});

chooseTimes(myRentalsRouter, me);

myRentalsRouter.post("/bookings/:id/cancel", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const { user } = currentAuth(req);
  const reply = await writeOnce(req, `me/bookings/${id}/cancel`, {}, 200, (tx) => cancelBooking(tx, user, id, "Cancelled by the farmer"));
  res.status(reply.status).json(reply.body);
});
