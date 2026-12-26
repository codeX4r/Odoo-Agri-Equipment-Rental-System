import { Router, type Request } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { aheadOf, queuePlace } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { invoiceParts, invoiceView } from "../lib/invoices.js";
import { day, fromDate, id as recordId, toDate, today } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { loanParts, loanView } from "../lib/tools.js";
import { bookingParts, bookingView, jobParts, jobView } from "../lib/work.js";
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

myRentalsRouter.get("/", async (req, res) => {
  const farmer = await me(req);
  const [requests, bookings, invoices, tools] = await Promise.all([
    // Only ones sent from this account. The phone alone does not prove who asked.
    db.request.findMany({ where: { ...isOpen, field: { farmerId: farmer.id } }, orderBy: { id: "desc" }, take: 20 }),
    db.booking.findMany({ where: { field: { farmerId: farmer.id } }, include: { ...bookingParts, job: { include: jobParts } }, orderBy: { id: "desc" }, take: 50 }),
    db.invoice.findMany({ where: { farmerId: farmer.id, cancelledAt: null }, include: invoiceParts, orderBy: { id: "desc" }, take: 50 }),
    db.toolLoan.findMany({ where: { farmerId: farmer.id, returnedAt: null }, include: loanParts, orderBy: { dueOn: "asc" } }),
  ]);
  res.json({
    requests: requests.map(requestView),
    bookings: await Promise.all(bookings.map(async (b) => ({
      booking: bookingView(b),
      job: b.job && jobView(b.job),
      queue_place: await queuePlace(db, b),
      ahead: b.status === "QUEUED" ? (await aheadOf(db, b, 10)).map((x) => ({ village: x.field.farmer.village, received_at: x.receivedAt.toISOString() })) : [],
    }))),
    invoices: invoices.map(invoiceView),
    tools: tools.map(loanView),
  });
});

const body = z.strictObject({
  field_id: z.int().positive().max(2147483647),
  machine: z.enum(["rotavator", "seed_drill", "harvester", "straw_reaper", "tool"]),
  wanted_date: day,
  note: text(500).optional(),
});
myRentalsRouter.post("/requests", async (req, res) => {
  const b = body.parse(req.body);
  const farmer = await me(req);
  const reply = await writeOnce(req, "me/requests", b, 201, async (tx) => {
    if (b.wanted_date < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
    const field = await tx.field.findFirst({ where: { id: b.field_id, farmerId: farmer.id } });
    if (!field) throw new ApiError(404, "NOT_FOUND", "Field not found.");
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
