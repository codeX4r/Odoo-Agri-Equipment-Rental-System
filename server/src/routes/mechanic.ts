import { Router, type Request } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, TicketStatus, type ServicePlan, type SparePart } from "../generated/prisma/client.js";
import { detailOf, logActivity } from "../lib/activity.js";
import { ApiError } from "../lib/errors.js";
import { listMachine } from "../lib/machines.js";
import { checkRepair, lockRepair, placeOf, repairParts, repairRoute } from "../lib/repairs.js";
import { currentAuth, requireRole } from "../lib/session.js";

export const mechanicRouter = Router();
mechanicRouter.use(requireRole("MECHANIC"));

const label = z.string().trim().min(1).max(120);
const code = z.string().trim().regex(/^[a-z0-9_-]{1,40}$/i).toUpperCase();
const id = z.int().positive().max(2147483647);
const pathId = z.string().regex(/^\d+$/).transform(Number).pipe(id);
const hours = z.string().regex(/^\d{1,9}(\.\d)?$/);
const nextHours = hours.refine(v => Number(v) > 0);
const count = z.int().min(0).max(1000000);
const price = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const missing = () => new ApiError(404, "NOT_FOUND", "Record not found.");
const conflict = (message: string) => new ApiError(409, "CONFLICT", message);
type Tx = Prisma.TransactionClient;

// Claim the key and save the exact HTTP result in the same transaction as the write.
function post(path: string, status: number, write: (tx: Tx, req: Request, mechanic: number) => Promise<unknown>) {
  mechanicRouter.post(path, async (req, res) => {
    const mechanic_id = currentAuth(req).user.id;
    const key = label.parse(req.get("Idempotency-Key"));
    const scope = { mechanic_id, route: req.path, key };
    const where = { mechanic_id_route_key: scope };
    const expected = path === "/tickets/:id/status" ? req.get("X-Ticket-Snapshot") : undefined;
    const payload = JSON.stringify(expected === undefined ? req.body ?? null : [expected, req.body]);
    try {
      const result = await db.$transaction(async tx => {
        const current = path === "/tickets/:id/status" ? await lockRepair(tx, pathId.parse(req.params.id), mechanic_id) : undefined;
        const claim = await tx.mechanicRequest.createMany({ data: [{ ...scope, payload }], skipDuplicates: true });
        if (!claim.count) {
          const saved = await tx.mechanicRequest.findUniqueOrThrow({ where });
          if (saved.payload !== payload) throw conflict("Key already used for another request.");
          return saved.response;
        }
        if (current && expected !== undefined) checkRepair(expected, current);
        const response = JSON.parse(JSON.stringify(await write(tx, req, mechanic_id)));
        await tx.mechanicRequest.update({ where, data: { response } });
        await logActivity(tx, mechanic_id, `mechanic${path}`, typeof response?.id === "number" ? response.id : null, [response?.machine_code ?? response?.name, detailOf(req.body)].filter(Boolean).join(". "));
        return response;
      });
      res.status(status).json(result);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
        throw conflict("Duplicate record or machine already under maintenance.");
      throw err;
    }
  });
}

const planBody = z.strictObject({
  machine_code: code, machine_type: label, meter_hours: hours, next_service_hours: nextHours,
  before_season: label.optional(),
});
post("/service-plans", 201, async (tx, req) => {
  const data = planBody.parse(req.body);
  await listMachine(tx, data.machine_code, data.machine_type, data.meter_hours);
  return tx.servicePlan.create({ data });
});

post("/service-plans/:code/meter", 200, async (tx, req) => {
  const machine_code = code.parse(req.params.code);
  const { meter_hours } = z.strictObject({ meter_hours: hours }).parse(req.body);
  const [plan] = await tx.servicePlan.updateManyAndReturn({
    where: { machine_code, meter_hours: { lte: meter_hours } }, data: { meter_hours },
  });
  if (plan) {
    await tx.equipment.updateMany({ where: { code: machine_code, meterHours: { lt: meter_hours } }, data: { meterHours: meter_hours } });
    return plan;
  }
  if (!await tx.servicePlan.findUnique({ where: { machine_code } })) throw missing();
  throw conflict("Meter cannot go backwards.");
});

function due(plan: ServicePlan) {
  const hours_left = plan.next_service_hours.minus(plan.meter_hours);
  return { ...plan, hours_left, due: hours_left.lt(0) ? "overdue" : hours_left.lte(50) ? "due_soon" : "ok" };
}

async function plans() {
  const rows = await db.servicePlan.findMany({ orderBy: { machine_code: "asc" } });
  return rows.map(due).sort((a, b) => a.hours_left.cmp(b.hours_left));
}

mechanicRouter.get("/service-plans", async (_req, res) => {
  res.json({ items: await plans(), next_cursor: null });
});

const partBody = z.strictObject({ name: label, fits: label, stock: count, minimum: count, unit_price: price });
post("/parts", 201, async (tx, req) => tx.sparePart.create({ data: partBody.parse(req.body) }));

post("/parts/:id/receive", 200, async (tx, req) => {
  const part = pathId.parse(req.params.id);
  const { quantity, unit_price } = z.strictObject({ quantity: count.positive(), unit_price: price.optional() }).parse(req.body);
  const [updated] = await tx.sparePart.updateManyAndReturn({
    where: { id: part, stock: { lte: 2147483647 - quantity } }, data: { stock: { increment: quantity }, unit_price },
  });
  if (updated) return updated;
  if (!await tx.sparePart.findUnique({ where: { id: part } })) throw missing();
  throw conflict("Stock limit exceeded.");
});

function stock(part: SparePart) {
  const to_buy = Math.max(0, part.minimum - part.stock);
  return { ...part, to_buy, purchase_cost: part.unit_price.mul(to_buy),
    status: !part.stock ? "out_of_stock" : part.stock < part.minimum ? "low" : "ok" };
}

async function parts() {
  const rows = await db.sparePart.findMany({ orderBy: { id: "asc" } });
  return rows.map(stock);
}

mechanicRouter.get("/parts", async (_req, res) => {
  res.json({ items: await parts(), next_cursor: null });
});

const report = z.strictObject({
  machine_code: code, kind: z.enum(["breakdown", "service"]), issue: z.string().trim().min(1).max(1000),
  location: label.optional(),
});
post("/tickets", 201, async (tx, req, mechanic_id) => {
  const data = report.parse(req.body);
  const plan = await tx.servicePlan.findUnique({ where: { machine_code: data.machine_code } });
  if (!plan) throw missing();
  const status = data.kind === "service" ? "in_repair" : "reported";
  return tx.maintenanceTicket.create({ data: {
    // Found in the workshop, so there is nobody to choose.
    ...data, status, meter_hours: plan.meter_hours, assigned_to_id: mechanic_id, assigned_at: new Date(), events: { create: { mechanic_id, status } },
  } });
});

const action = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("in_repair"), ready_at: z.iso.datetime({ offset: true }).optional() }),
  z.strictObject({ status: z.literal("waiting_for_part"), needed_part_id: id, ready_at: z.iso.datetime({ offset: true }).optional() }),
  z.strictObject({
    status: z.literal("fixed"), work_done: z.string().trim().min(1).max(2000),
    hours_spent: z.string().regex(/^\d{1,6}(\.\d{1,2})?$/).refine(v => Number(v) > 0),
    next_service_hours: nextHours.optional(),
    parts: z.array(z.strictObject({ part_id: id, quantity: count.positive() })).max(100).default([]),
  }),
]);

post("/tickets/:id/status", 200, async (tx, req, mechanic_id) => {
  const ticket_id = pathId.parse(req.params.id);
  const data = action.parse(req.body);
  const ticket = await tx.maintenanceTicket.findFirst({ where: { id: ticket_id, assigned_to_id: mechanic_id } });
  if (!ticket) throw missing();
  const { status } = data;
  const allowed = status === "in_repair"
    ? ticket.status === "reported" || ticket.status === "waiting_for_part"
    : ticket.status === "in_repair";
  if (!allowed) throw conflict("Invalid ticket transition.");
  const needed_part_id = data.status === "waiting_for_part" ? data.needed_part_id : null;
  if (needed_part_id && !await tx.sparePart.findUnique({ where: { id: needed_part_id } })) throw missing();
  const changed = await tx.maintenanceTicket.updateMany({
    where: { id: ticket_id, status: ticket.status, assigned_to_id: mechanic_id },
    data: { status, ready_at: data.status === "fixed" ? null : data.ready_at ?? null },
  });
  if (!changed.count) throw conflict("Ticket changed. Refresh and try again.");
  await tx.maintenanceEvent.create({ data: { ticket_id, mechanic_id, status, needed_part_id } });
  if (data.status !== "fixed") return tx.maintenanceTicket.findUniqueOrThrow({ where: { id: ticket_id } });

  if (ticket.kind === "service" && !data.next_service_hours)
    throw new ApiError(422, "VALIDATION_ERROR", "Set the next service reading.");
  if (data.next_service_hours) {
    const updated = await tx.servicePlan.updateMany({
      where: { machine_code: ticket.machine_code, meter_hours: { lt: data.next_service_hours } },
      data: { next_service_hours: data.next_service_hours },
    });
    if (!updated.count) throw conflict("Next service must be above the current meter.");
  }

  const required = await tx.maintenanceEvent.findMany({
    where: { ticket_id, needed_part_id: { not: null } }, select: { needed_part_id: true },
  });
  if (required.some(event => !data.parts.some(p => p.part_id === event.needed_part_id)))
    throw conflict("Include every required part before closing the ticket.");
  let parts_cost = new Prisma.Decimal(0);
  const uses: Prisma.PartUsageUncheckedCreateWithoutTicketInput[] = [];
  // Lock stock in a consistent order across simultaneous repairs.
  for (const { part_id, quantity } of data.parts.sort((a, b) => a.part_id - b.part_id)) {
    if (uses.at(-1)?.part_id === part_id) throw new ApiError(422, "VALIDATION_ERROR", "Combine duplicate part lines.");
    const [part] = await tx.sparePart.updateManyAndReturn({
      where: { id: part_id, stock: { gte: quantity } }, data: { stock: { decrement: quantity } },
    });
    if (!part) throw conflict("Part unavailable or insufficient stock.");
    uses.push({ part_id, quantity, unit_price: part.unit_price });
    parts_cost = parts_cost.plus(part.unit_price.mul(quantity));
  }
  return tx.maintenanceTicket.update({
    where: { id: ticket_id },
    data: { fixed_at: new Date(), work_done: data.work_done, hours_spent: data.hours_spent,
      parts_cost, parts: { create: uses } },
    include: { parts: true },
  });
});

/** Mechanics only see the repairs given to them. */
const withPlace = (ticket: Prisma.MaintenanceTicketGetPayload<{ include: typeof repairParts }>) => {
  const { plan: _plan, booking: _booking, events: _events, ...rest } = ticket;
  return { ...rest, ...placeOf(ticket) };
};
mechanicRouter.get("/tickets/:id", async (req, res) => {
  const ticket = await db.maintenanceTicket.findFirst({
    where: { id: pathId.parse(req.params.id), OR: [{ assigned_to_id: currentAuth(req).user.id }, { status: "fixed" }] }, // finished ones are the machine's history
    include: { ...repairParts, plan: true, events: { orderBy: { id: "asc" }, include: { mechanic: { select: { name: true, phone: true } } } }, parts: { include: { part: true } } },
  });
  if (!ticket) throw missing();
  const { booking: _, ...rest } = ticket;
  const photos = await db.idempotencyKey.findMany({
    where: { userId: currentAuth(req).user.id, route: repairRoute(ticket.id) }, select: { key: true }, orderBy: { createdAt: "asc" },
  });
  res.json({ ...rest, ...placeOf(ticket), plan: due(ticket.plan), photo_ids: photos.map(p => p.key) });
});

mechanicRouter.get("/tickets", async (req, res) => {
  const { machine_code, status, cursor, limit } = z.strictObject({
    machine_code: code.optional(), status: z.enum(TicketStatus).optional(),
    cursor: pathId.optional(), limit: pathId.pipe(z.number().max(100)).default(25),
  }).parse(req.query);
  const items = await db.maintenanceTicket.findMany({
    where: { assigned_to_id: currentAuth(req).user.id, machine_code, status, id: { lt: cursor } }, orderBy: { id: "desc" }, take: limit + 1,
    include: repairParts,
  });
  const more = items.length > limit;
  if (more) items.pop();
  res.json({ items: items.map(withPlace), next_cursor: more ? items.at(-1)?.id : null });
});

mechanicRouter.get("/history/:code", async (req, res) => {
  const machine_code = code.parse(req.params.code);
  const instant = z.iso.datetime({ offset: true }).transform(value => new Date(value));
  const { from, until } = z.strictObject({ from: instant.optional(), until: instant.optional() })
    .refine(q => !q.from || !q.until || q.from < q.until, "Invalid date range.").parse(req.query);
  const [plan, last_service, items] = await Promise.all([
    db.servicePlan.findUnique({ where: { machine_code } }),
    db.maintenanceTicket.findFirst({
      where: { machine_code, kind: "service", status: "fixed" }, orderBy: { fixed_at: "desc" },
      select: { meter_hours: true, fixed_at: true },
    }),
    db.maintenanceTicket.findMany({
      where: { machine_code, status: "fixed", fixed_at: { gte: from, lt: until } },
      orderBy: [{ fixed_at: "desc" }, { id: "desc" }],
      include: { parts: { include: { part: { select: { name: true } } } } },
    }),
  ]);
  if (!plan) throw missing();
  const parts_cost = items.reduce((sum, item) => sum.plus(item.parts_cost), new Prisma.Decimal(0));
  res.json({ plan: due(plan), last_service, parts_cost, items, next_cursor: null });
});

mechanicRouter.get("/dashboard", async (req, res) => {
  const offline = req.query.offline === "1";
  const [tickets, schedule, inventory] = await Promise.all([
    db.maintenanceTicket.findMany({ where: { assigned_to_id: currentAuth(req).user.id, status: { not: "fixed" } }, orderBy: [{ kind: "asc" }, { id: "asc" }],
      include: offline ? { ...repairParts, plan: true, events: { orderBy: { id: "asc" }, include: repairParts.events.include } } : repairParts }),
    plans(), parts(),
  ]);
  const to_buy = inventory.filter(p => p.to_buy > 0);
  res.json({
    broken_down: tickets.filter(t => t.kind === "breakdown").length,
    overdue: schedule.filter(p => p.due === "overdue").length,
    due_soon: schedule.filter(p => p.due === "due_soon").length,
    tickets: tickets.map(t => offline ? {
      ...withPlace(t), phone: null, contact_phone: null, plan: due(t.plan as ServicePlan), parts: [],
      events: t.events.map(({ id, status, needed_part_id, created_at }) => ({ id, status, needed_part_id, created_at })),
    } : withPlace(t)),
    ...(offline && { inventory }), service: schedule.slice(0, 5), to_buy,
    purchase_total: to_buy.reduce((sum, p) => sum.plus(p.purchase_cost), new Prisma.Decimal(0)),
  });
});

