import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type Request as SavedRequest, type RequestChannel } from "../generated/prisma/client.js";
import { requestLimits } from "../lib/attempts.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { personName, phone, text } from "../lib/identity.js";
import { day, decimal, fromDate, id as recordId, pageQuery, paged, toDate, today } from "../lib/input.js";
import { requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";

/** Calls, missed calls, WhatsApp and the website form in one inbox. Nothing leaves it without a booking or a reason. */
export const requestsRouter = Router();

const machine = z.enum(["tractor", "rotavator", "seed_drill", "harvester", "straw_reaper", "tool"]);
const details = {
  phone,
  name: personName.optional(),
  village: text(100).optional(),
  machine: machine.optional(),
  wanted_date: day.optional(),
  note: text(500).optional(),
};
const staffBody = z.strictObject({
  channel: z.enum(["call", "missed_call", "whatsapp"]).transform((c) => c.toUpperCase() as RequestChannel),
  is_group: z.boolean().default(false),
  ...details,
});
/** A stranger's form, so the parts we need to call back are required. */
const publicBody = z
  .strictObject({
    ...details,
    name: personName,
    village: text(100),
    machine,
    wanted_date: day,
    district: text(100),
    crop: text(50).optional(),
    input_area: decimal(5, 2).optional(),
    unit: z.enum(["bigha", "acre"]).optional(),
    is_group: z.boolean(),
  })
  .refine((b) => b.machine === "tool" || (b.crop && b.input_area && b.unit), "Enter the crop and the field size.");

export const isOpen = { status: { in: ["NEW", "CALLBACK"] } } satisfies Prisma.RequestWhereInput;
export const requestParts = { bookings: { select: { id: true }, orderBy: { id: "asc" } }, group: { select: { id: true, name: true } } } satisfies Prisma.RequestInclude;
type Row = Prisma.RequestGetPayload<{ include: typeof requestParts }>;
type Known = { id: number; name: string; village: string } | undefined;

const view = (r: Row, farmer: Known) => ({
  id: r.id,
  channel: r.channel.toLowerCase(),
  phone: r.phone,
  name: r.name,
  village: r.village,
  district: r.district,
  machine: r.machine,
  crop: r.crop,
  input_area: r.inputArea?.toString() ?? null,
  unit: r.unit?.toLowerCase() ?? null,
  wanted_date: r.wantedDate && fromDate(r.wantedDate),
  is_group: r.isGroup,
  note: r.note,
  status: r.status.toLowerCase(),
  close_reason: r.closeReason,
  received_at: r.receivedAt.toISOString(),
  farmer: farmer ?? null, // found by phone, so a returning farmer repeats nothing
  field_id: r.fieldId,
  has_voice: r.voiceKey !== null,
  booking_ids: r.bookings.map((b) => b.id),
  group: r.group,
});

async function views(tx: Prisma.TransactionClient, rows: Row[]) {
  const farmers = await tx.farmer.findMany({ where: { phone: { in: rows.map((r) => r.phone) } }, select: { id: true, name: true, village: true, phone: true } });
  const byPhone = new Map(farmers.map((f) => [f.phone, f]));
  return rows.map((r) => {
    const f = byPhone.get(r.phone);
    return view(r, f && { id: f.id, name: f.name, village: f.village });
  });
}

requestsRouter.get("/", requireRole(...OFFICE), async (req, res) => {
  const { status, cursor, limit } = z.object({ status: z.enum(["open", "converted", "closed"]).default("open"), ...pageQuery.shape }).parse(req.query);
  const where = status === "open" ? isOpen : { status: status === "converted" ? ("CONVERTED" as const) : ("CLOSED" as const) };
  // Open requests are answered oldest first. The others are history.
  const orderBy: Prisma.RequestOrderByWithRelationInput[] = [{ receivedAt: status === "open" ? "asc" : "desc" }, { id: "asc" }];
  const [rows, byStatus] = await Promise.all([
    db.request.findMany({ where, include: requestParts, orderBy, take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }) }),
    db.request.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (...wanted: string[]) => byStatus.reduce((sum, s) => sum + (wanted.includes(s.status) ? s._count : 0), 0);
  const page = paged(rows, limit, (r) => r);
  res.json({ items: await views(db, page.items), next_cursor: page.next_cursor, counts: { open: count(...isOpen.status.in), converted: count("CONVERTED"), closed: count("CLOSED") } });
});

requestsRouter.get("/:id", requireRole(...OFFICE), async (req, res) => {
  const row = await db.request.findUnique({ where: { id: recordId.parse(req.params.id) }, include: requestParts });
  if (!row) throw new ApiError(404, "NOT_FOUND", "Request not found.");
  res.json((await views(db, [row]))[0]);
});

requestsRouter.post("/", requireRole(...OFFICE), async (req, res) => {
  const { wanted_date, is_group, ...body } = staffBody.parse(req.body);
  const reply = await writeOnce(req, "requests", { ...body, wanted_date, is_group }, 201, async (tx) => {
    const row = await tx.request.create({ data: { ...body, isGroup: is_group, wantedDate: wanted_date && toDate(wanted_date) }, include: requestParts });
    return (await views(tx, [row]))[0]!;
  });
  res.status(reply.status).json(reply.body);
});

/** Changes an open request. The lock stops it being closed and booked at the same time. */
async function change(tx: Prisma.TransactionClient, id: number, data: Prisma.RequestUncheckedUpdateInput) {
  const row = await lockRequest(tx, id);
  if (row.status === "CONVERTED" || row.status === "CLOSED") throw new ApiError(409, "WRONG_STATUS", "This request is already finished.", { status: row.status.toLowerCase() });
  return (await views(tx, [await tx.request.update({ where: { id }, data, include: requestParts })]))[0]!;
}
export async function lockRequest(tx: Prisma.TransactionClient, id: number): Promise<SavedRequest> {
  await tx.$queryRaw`SELECT id FROM requests WHERE id = ${id} FOR UPDATE`;
  const row = await tx.request.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "NOT_FOUND", "Request not found.");
  return row;
}

/** A request gives an early place in the queue once. The person who asked may book more with it, nobody else. */
export async function usableRequest(tx: Prisma.TransactionClient, id: number, farmerId: number) {
  const request = await lockRequest(tx, id);
  if (request.status === "CLOSED") throw new ApiError(409, "WRONG_STATUS", "This request is closed.");
  if (request.status === "CONVERTED" && (await tx.farmer.findUnique({ where: { id: farmerId } }))?.phone !== request.phone) {
    throw new ApiError(409, "REQUEST_USED", `RQ-${request.id} is already booked for someone else.`);
  }
  return request;
}

requestsRouter.post("/:id/callback", requireRole(...OFFICE), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const reply = await writeOnce(req, `requests/${id}/callback`, {}, 200, (tx) => change(tx, id, { status: "CALLBACK" }));
  res.status(reply.status).json(reply.body);
});

requestsRouter.post("/:id/close", requireRole(...OFFICE), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = z.strictObject({ reason: text(500) }).parse(req.body);
  const reply = await writeOnce(req, `requests/${id}/close`, body, 200, (tx) => change(tx, id, { status: "CLOSED", closeReason: body.reason }));
  res.status(reply.status).json(reply.body);
});

/** The website form. No account, so it only gives back a number and never says whether the phone is known. */
export const publicRequestsRouter = Router();
publicRequestsRouter.post("/", ...requestLimits, async (req, res) => {
  const { wanted_date, is_group, input_area, unit, ...body } = publicBody.parse(req.body);
  if (wanted_date < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
  const data = {
    ...body, channel: "WEBSITE" as const, wantedDate: toDate(wanted_date), isGroup: is_group,
    inputArea: input_area, unit: unit === "acre" ? ("ACRE" as const) : unit === "bigha" ? ("BIGHA" as const) : undefined,
  };
  // Pressing send twice, or again after a lost connection, does not make a second request.
  const again = await db.request.findFirst({
    where: { ...isOpen, channel: "WEBSITE", phone: data.phone, machine: data.machine, wantedDate: data.wantedDate, isGroup: is_group, receivedAt: { gt: new Date(Date.now() - 10 * 60 * 1000) } },
  });
  const { id } = again ?? (await db.request.create({ data }));
  res.status(201).json({ request_id: id });
});
