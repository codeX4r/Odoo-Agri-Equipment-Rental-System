import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { Leave, LeaveStatus, Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { day, dayEnd, dayStart, fromDate, pageQuery, paged, id as recordId, text, toDate, today } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, OFFICE } from "../lib/work.js";

/** Operators ask for days off, and a manager or owner decides. */
export const leaveRouter = Router();

const parts = { operator: { select: { name: true } } } satisfies Prisma.LeaveInclude;
const leaveView = (l: Leave & { operator: { name: string } }) => ({
  id: l.id,
  operator_id: l.operatorId,
  operator: l.operator.name,
  from_date: fromDate(l.fromDate),
  to_date: fromDate(l.toDate),
  reason: l.reason,
  status: l.status.toLowerCase(),
  requested_at: l.requestedAt.toISOString(),
  decided_at: l.decidedAt?.toISOString() ?? null,
  decided_by: l.decidedById,
});
/** All leave changes for one operator wait for each other. */
const lockOperator = (tx: Prisma.TransactionClient, id: number) => tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;

const listQuery = z.object({
  status: z.enum(["pending", "approved", "rejected", "cancelled"]).transform((s) => s.toUpperCase() as LeaveStatus).optional(),
  operator_id: recordId.optional(),
  ...pageQuery.shape,
});

leaveRouter.get("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { user } = currentAuth(req);
  const { status, operator_id, cursor, limit } = listQuery.parse(req.query);
  const rows = await db.leave.findMany({
    where: { status, operatorId: user.role === "OPERATOR" ? user.id : operator_id },
    include: parts,
    orderBy: { id: "desc" },
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  res.json(paged(rows, limit, leaveView));
});

const requestBody = z
  .strictObject({ from_date: day, to_date: day, reason: text, operator_id: recordId.optional() })
  .refine((b) => b.from_date <= b.to_date, { path: ["to_date"], message: "The last day cannot be before the first day." });

leaveRouter.post("/", requireRole(...FIELD_WORK), async (req, res) => {
  const { user } = currentAuth(req);
  const body = requestBody.parse(req.body);
  const operatorId = user.role === "OPERATOR" ? user.id : body.operator_id;
  if (!operatorId) throw new ApiError(422, "OPERATOR_REQUIRED", "Choose the operator who needs leave.");
  const reply = await db.$transaction(async (tx) => {
    await lockOperator(tx, user.id); // also makes copies of this request wait, whatever operator they name
    if (operatorId !== user.id) await lockOperator(tx, operatorId);
    return once(tx, req, "leave", body, 201, async () => {
      const operator = await tx.user.findFirst({ where: { id: operatorId, role: "OPERATOR", active: true } });
      if (!operator) throw new ApiError(404, "NOT_FOUND", "Operator not found.");
      if (body.from_date < today()) throw new ApiError(422, "PAST_DATE", "Leave cannot start in the past.");
      const dates = { fromDate: toDate(body.from_date), toDate: toDate(body.to_date) };
      const overlap = await tx.leave.findFirst({
        where: { operatorId, status: { notIn: ["REJECTED", "CANCELLED"] }, fromDate: { lte: dates.toDate }, toDate: { gte: dates.fromDate } },
      });
      if (overlap) throw new ApiError(409, "LEAVE_OVERLAP", "Leave is already requested for some of these days.", { leave_id: overlap.id });
      return leaveView(await tx.leave.create({ data: { operatorId, ...dates, reason: body.reason }, include: parts }));
    });
  });
  res.status(reply.status).json(reply.body);
});

const decide = (action: "approve" | "reject"): RequestHandler => async (req, res) => {
  const id = recordId.parse(req.params.id);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const found = await tx.leave.findUnique({ where: { id } });
    if (!found) throw new ApiError(404, "NOT_FOUND", "Leave request not found.");
    await lockOperator(tx, found.operatorId);
    return once(tx, req, `leave/${id}/${action}`, {}, 200, async () => {
      const leave = await tx.leave.findUniqueOrThrow({ where: { id } });
      if (leave.status !== "PENDING") {
        throw new ApiError(409, "WRONG_STATUS", "This request is already decided.", { status: leave.status.toLowerCase() });
      }
      if (action === "approve") {
        const booked = await tx.booking.findMany({
          where: {
            status: { in: ["SCHEDULED", "IN_PROGRESS"] },
            slots: {
              some: {
                active: true,
                resource: { operatorId: leave.operatorId },
                busyFrom: { lt: dayEnd(fromDate(leave.toDate)) },
                busyUntil: { gt: dayStart(fromDate(leave.fromDate)) },
              },
            },
          },
          select: { id: true },
          orderBy: { id: "asc" },
        });
        if (booked.length) {
          throw new ApiError(409, "OPERATOR_BOOKED", "The operator has work on these days. Move it first.", { booking_ids: booked.map((b) => b.id) });
        }
      }
      return leaveView(await tx.leave.update({
        where: { id },
        data: { status: action === "approve" ? "APPROVED" : "REJECTED", decidedAt: new Date(), decidedById: user.id },
        include: parts,
      }));
    });
  });
  res.status(reply.status).json(reply.body);
};
leaveRouter.post("/:id/approve", requireRole(...OFFICE), decide("approve"));
leaveRouter.post("/:id/reject", requireRole(...OFFICE), decide("reject"));

/** Plans change. Leave that has begun ends yesterday, and leave still to come is taken back completely. */
leaveRouter.post("/:id/cancel", requireRole(...FIELD_WORK), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const found = await tx.leave.findFirst({ where: { id, ...(user.role === "OPERATOR" && { operatorId: user.id }) } });
    if (!found) throw new ApiError(404, "NOT_FOUND", "Leave request not found.");
    await lockOperator(tx, user.id);
    if (found.operatorId !== user.id) await lockOperator(tx, found.operatorId);
    return once(tx, req, `leave/${id}/cancel`, {}, 200, async () => {
      const leave = await tx.leave.findUniqueOrThrow({ where: { id } });
      if ((leave.status !== "PENDING" && leave.status !== "APPROVED") || fromDate(leave.toDate) < today()) throw new ApiError(409, "WRONG_STATUS", "This leave is already over or decided.", { status: leave.status.toLowerCase() });
      const begun = fromDate(leave.fromDate) < today();
      const yesterday = new Date(toDate(today()).getTime() - 24 * 60 * 60 * 1000);
      return leaveView(await tx.leave.update({ where: { id }, data: begun ? { toDate: yesterday } : { status: "CANCELLED" }, include: parts }));
    });
  });
  res.status(reply.status).json(reply.body);
});
