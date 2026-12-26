import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type Field } from "../generated/prisma/client.js";
import { queueBookings, service } from "../lib/bookings.js";
import { ApiError } from "../lib/errors.js";
import { toAcres, village } from "../lib/farmers.js";
import { writeOnce } from "../lib/idempotency.js";
import { personName, phone, text } from "../lib/identity.js";
import { day, decimal, id as recordId, today } from "../lib/input.js";
import { requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";
import { lockRequest } from "./requests.js";

/** One request for many families, with one agreed rate. Its bookings share the time the group asked. */
export const groupsRouter = Router();
groupsRouter.use(requireRole(...OFFICE));

const parts = {
  contact: { select: { id: true, name: true, phone: true } },
  bookings: { where: { status: { not: "CANCELLED" } }, orderBy: { id: "asc" }, include: { field: { include: { farmer: { select: { name: true } } } } } },
} satisfies Prisma.GroupInclude;
const view = (g: Prisma.GroupGetPayload<{ include: typeof parts }>) => ({
  id: g.id,
  name: g.name,
  contact: g.contact,
  families: g.families,
  service: g.service.toLowerCase(),
  agreed_rate: g.agreedRate.toFixed(2),
  received_at: g.receivedAt.toISOString(),
  bookings: g.bookings.map((b) => ({
    id: b.id, status: b.status.toLowerCase(), farmer: b.field.farmer.name, area_acres: (b.acres ?? b.field.areaAcres).toFixed(2),
    requested_date: b.requestedDate.toISOString().slice(0, 10), start_at: b.startAt?.toISOString() ?? null,
  })),
});

groupsRouter.get("/", async (_req, res) => {
  res.json({ items: (await db.group.findMany({ include: parts, orderBy: { id: "desc" }, take: 100 })).map(view) });
});

const body = z.strictObject({
  name: text(100),
  contact_id: z.int().positive(),
  families: z.int().min(2).max(500),
  service,
  agreed_rate: decimal(7, 2),
  request_id: z.int().positive().optional(),
});
groupsRouter.post("/", async (req, res) => {
  const { contact_id, agreed_rate, request_id, ...group } = body.parse(req.body);
  const reply = await writeOnce(req, "groups", { ...group, contact_id, agreed_rate, request_id }, 201, async (tx) => {
    if (!(await tx.farmer.findUnique({ where: { id: contact_id } }))) throw new ApiError(404, "NOT_FOUND", "Farmer not found.");
    const request = request_id ? await lockRequest(tx, request_id) : null;
    if (request && request.status !== "NEW" && request.status !== "CALLBACK") throw new ApiError(409, "WRONG_STATUS", "This request is already finished.");
    if (request) await tx.request.update({ where: { id: request.id }, data: { status: "CONVERTED" } });
    return view(await tx.group.create({
      data: { ...group, contactId: contact_id, agreedRate: agreed_rate, requestId: request?.id, receivedAt: request?.receivedAt ?? new Date() },
      include: parts,
    }));
  });
  res.status(reply.status).json(reply.body);
});

const members = z.strictObject({
  requested_date: day,
  village,
  district_id: z.int().positive(),
  unit: z.enum(["bigha", "acre"]).transform((u) => u.toUpperCase() as "BIGHA" | "ACRE"),
  crop: text(50),
  // A saved farmer needs only the phone. A new one also needs a name and a field size.
  rows: z.array(z.strictObject({ phone, name: personName.optional(), size: decimal(5, 2).optional() })).min(1).max(50),
});
/** Two people adding families to one group wait for each other here. Unfinished work that was booked again counts once. */
export async function lockGroup(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM booking_groups WHERE id = ${id} FOR UPDATE`;
  const group = await tx.group.findUnique({ where: { id }, include: { bookings: { where: { status: { not: "CANCELLED" }, OR: [{ continuesId: null }, { continues: { status: "CANCELLED" } }] }, select: { fieldId: true } } } });
  if (!group) throw new ApiError(404, "NOT_FOUND", "Group not found.");
  return group;
}
/** Books many families of a group in one step. Everything is saved, or nothing with a reason for each row. */
groupsRouter.post("/:id/bookings", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = members.parse(req.body);
  const reply = await writeOnce(req, `groups/${id}/bookings`, body, 201, async (tx, userId) => {
    if (body.requested_date < today()) throw new ApiError(422, "PAST_DATE", "Choose today or a later date.");
    const group = await lockGroup(tx, id);
    const room = group.families - group.bookings.length;
    if (body.rows.length > room) throw new ApiError(409, "GROUP_FULL", `This group has room for ${room} more of ${group.families} families.`);
    const district = await tx.district.findUnique({ where: { id: body.district_id } });
    if (!district) throw new ApiError(422, "UNKNOWN_DISTRICT", "Choose a district from the list.");
    const { basis } = await tx.serviceRate.findUniqueOrThrow({ where: { service: group.service } });
    const saved = new Map((await tx.farmer.findMany({ where: { phone: { in: body.rows.map((r) => r.phone) } }, include: { district: true, fields: { orderBy: { id: "asc" } } } })).map((f) => [f.phone, f]));
    const booked = new Set(group.bookings.map((b) => b.fieldId));

    const problems: { row: number; message: string }[] = [];
    const seen = new Set<string>();
    const ready: { row: (typeof body.rows)[number]; farmerId?: number | undefined; field?: Field | undefined; area?: ReturnType<typeof toAcres> }[] = [];
    for (const [index, row] of body.rows.entries()) {
      const farmer = saved.get(row.phone);
      const refuse = (message: string) => void problems.push({ row: index + 1, message });
      if (seen.has(row.phone)) { refuse("This phone is in the list twice."); continue; }
      seen.add(row.phone);
      if (!farmer && !row.name) { refuse("This phone is new. Enter a name."); continue; }
      if (!row.size && !farmer?.fields.length) { refuse("No field is saved. Enter the size."); continue; }
      try {
        const area = row.size ? toAcres(new Prisma.Decimal(row.size), body.unit, farmer?.district ?? district) : undefined;
        // The same size again is the field we know, so nobody ends up with it twice.
        const known = farmer?.fields.filter((f) => !area || f.areaAcres.equals(area.areaAcres)) ?? [];
        const field = known.find((f) => !booked.has(f.id));
        if (known.length && !field) refuse("Already booked in this group.");
        else ready.push({ row, farmerId: farmer?.id, field, ...(area && { area }) });
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        refuse(err.message);
      }
    }
    if (problems.length) throw new ApiError(422, "ROWS_TO_CORRECT", "Nothing was saved. Correct these rows.", { problems });

    // Saved together, so fifty families take as long as one.
    const added = await tx.farmer.createManyAndReturn({ data: ready.filter((r) => !r.farmerId).map(({ row }) => ({ name: row.name!, phone: row.phone, village: body.village, districtId: district.id })), select: { id: true, phone: true } });
    const idOf = new Map(added.map((f) => [f.phone, f.id]));
    const farmerOf = (r: (typeof ready)[number]) => r.farmerId ?? idOf.get(r.row.phone)!;
    const fields = await tx.field.createManyAndReturn({ data: ready.filter((r) => !r.field).map((r) => ({ farmerId: farmerOf(r), crop: body.crop, ...r.area! })), select: { id: true, farmerId: true } });
    const newField = new Map(fields.map((f) => [f.farmerId, f])); // each farmer is in the list once
    await queueBookings(tx, userId, ready.map((r) => ({
      field: r.field ?? newField.get(farmerOf(r))!, service: group.service, basis, rate: group.agreedRate, requestedDate: body.requested_date, receivedAt: group.receivedAt, crop: body.crop, groupId: id,
    })));
    return { ...view(await tx.group.findUniqueOrThrow({ where: { id }, include: parts })), added: ready.length };
  });
  res.status(reply.status).json(reply.body);
});
