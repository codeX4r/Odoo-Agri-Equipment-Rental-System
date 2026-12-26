import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma, type ToolKind } from "../generated/prisma/client.js";
import { billTool, takePayment } from "../lib/billing.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { text } from "../lib/identity.js";
import { day, id as recordId, pageQuery, paged, quantity, toDate, today } from "../lib/input.js";
import { requireRole } from "../lib/session.js";
import { settings } from "../lib/settings.js";
import { loanParts, loanView, settle } from "../lib/tools.js";
import { OFFICE } from "../lib/work.js";
import { lockRequest } from "./requests.js";

/** Sprayers and pumps that farmers take home against a deposit. */
export const toolsRouter = Router();
toolsRouter.use(requireRole(...OFFICE));

const toolParts = { loans: { where: { returnedAt: null }, include: loanParts } } satisfies Prisma.ToolInclude;
const toolView = (t: Prisma.ToolGetPayload<{ include: typeof toolParts }>) => ({
  id: t.id, code: t.code, kind: t.kind.toLowerCase(),
  status: t.loans.length ? "out" : t.inRepair ? "in_repair" : "in_store",
  loan: t.loans[0] ? loanView(t.loans[0]) : null,
});

toolsRouter.get("/", async (_req, res) => {
  res.json({ items: (await db.tool.findMany({ include: toolParts, orderBy: { code: "asc" } })).map(toolView) });
});

toolsRouter.get("/returned", async (req, res) => {
  const { cursor, limit } = pageQuery.parse(req.query);
  const rows = await db.toolLoan.findMany({
    where: { returnedAt: { not: null } }, include: loanParts, orderBy: [{ returnedAt: "desc" }, { id: "desc" }], take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  res.json(paged(rows, limit, loanView));
});

const addBody = z.strictObject({
  code: z.string().trim().regex(/^[a-z0-9_-]{1,40}$/i, "Use letters, numbers and dashes.").toUpperCase(),
  kind: z.enum(["battery_sprayer", "water_pump"]).transform((k) => k.toUpperCase() as ToolKind),
});
toolsRouter.post("/", requireRole("OWNER"), async (req, res) => {
  const body = addBody.parse(req.body);
  const reply = await writeOnce(req, "tools", body, 201, async (tx) => {
    if (await tx.tool.findUnique({ where: { code: body.code } })) throw new ApiError(409, "ALREADY_EXISTS", `${body.code} is already in the list.`);
    return toolView(await tx.tool.create({ data: body, include: toolParts }));
  });
  res.status(reply.status).json(reply.body);
});

/** Two people handing out the same tool wait for each other here. */
async function lockTool(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM tools WHERE id = ${id} FOR UPDATE`;
  const tool = await tx.tool.findUnique({ where: { id }, include: toolParts });
  if (!tool) throw new ApiError(404, "NOT_FOUND", "Tool not found.");
  return tool;
}

const giveBody = z.strictObject({ farmer_id: z.int().positive(), due_on: day, condition: text(500), request_id: z.int().positive().optional() });
toolsRouter.post("/:id/give", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = giveBody.parse(req.body);
  const reply = await writeOnce(req, `tools/${id}/give`, body, 201, async (tx, userId) => {
    const tool = await lockTool(tx, id);
    if (tool.loans.length) throw new ApiError(409, "TOOL_OUT", `${tool.code} is with ${tool.loans[0]!.farmer.name}.`);
    if (tool.inRepair) throw new ApiError(409, "TOOL_IN_REPAIR", `${tool.code} is being repaired.`);
    if (body.due_on <= today()) throw new ApiError(422, "PAST_DATE", "The return day must be after today.");
    if (!(await tx.farmer.findUnique({ where: { id: body.farmer_id } }))) throw new ApiError(404, "NOT_FOUND", "Farmer not found.");
    if (body.request_id) {
      const request = await lockRequest(tx, body.request_id);
      if (request.status !== "NEW" && request.status !== "CALLBACK") throw new ApiError(409, "WRONG_STATUS", "This request is already finished.");
      await tx.request.update({ where: { id: request.id }, data: { status: "CONVERTED" } });
    }
    const { toolDayRate, toolLateRate, toolDeposit } = await settings(tx);
    return loanView(await tx.toolLoan.create({
      data: {
        toolId: id, farmerId: body.farmer_id, requestId: body.request_id, outOn: toDate(today()), dueOn: toDate(body.due_on), conditionOut: body.condition,
        dayRate: toolDayRate, lateRate: toolLateRate, deposit: toolDeposit, givenById: userId,
      },
      include: loanParts,
    }));
  });
  res.status(reply.status).json(reply.body);
});

const returnBody = z
  .strictObject({ condition: text(500), damage: quantity(6), method: z.enum(["cash", "upi", "later"]), reference: text(100).optional() })
  .refine((b) => (b.method === "upi") === (b.reference !== undefined), { path: ["reference"], message: "A UPI payment needs its reference, and the others have none." });
toolsRouter.post("/loans/:id/return", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = returnBody.parse(req.body);
  const reply = await writeOnce(req, `loans/${id}/return`, body, 200, async (tx, userId) => {
    const found = await tx.toolLoan.findUnique({ where: { id } });
    if (!found) throw new ApiError(404, "NOT_FOUND", "Loan not found.");
    await lockTool(tx, found.toolId);
    const loan = await tx.toolLoan.findUniqueOrThrow({ where: { id } }); // again, now that nobody else can change it
    if (loan.returnedAt) throw new ApiError(409, "WRONG_STATUS", "This tool is already back.");
    const damage = new Prisma.Decimal(body.damage);
    const { hire, lateCharge, refund, collected } = settle(loan, damage);
    if (damage.gt(0)) await tx.tool.update({ where: { id: loan.toolId }, data: { inRepair: true } });
    await tx.toolLoan.update({
      where: { id }, data: { returnedAt: new Date(), conditionIn: body.condition, damage, hire, lateCharge, refund, collected, takenById: userId },
    });
    const bill = await billTool(tx, { id, farmerId: loan.farmerId, collected }, body.method === "later");
    if (body.method !== "later") {
      await takePayment(tx, bill.id, { amount: collected.toFixed(2), method: body.method === "cash" ? "CASH" : "UPI", reference: body.reference }, userId);
    }
    return loanView(await tx.toolLoan.findUniqueOrThrow({ where: { id }, include: loanParts }));
  });
  res.status(reply.status).json(reply.body);
});

toolsRouter.post("/:id/repaired", async (req, res) => {
  const id = recordId.parse(req.params.id);
  const reply = await writeOnce(req, `tools/${id}/repaired`, {}, 200, async (tx) => {
    await lockTool(tx, id);
    return toolView(await tx.tool.update({ where: { id }, data: { inRepair: false }, include: toolParts }));
  });
  res.status(reply.status).json(reply.body);
});
