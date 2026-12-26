import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { publicDistrict } from "../lib/farmers.js";
import { text } from "../lib/identity.js";
import { decimal, id } from "../lib/input.js";
import { requireRole } from "../lib/session.js";

/** Bigha sizes. Every role can read them. Only the owner can change them. */
export const districtsRouter = Router();
const factor = decimal(2, 6);
/** Pick a researched size, or type a factor confirmed locally. Exactly one of them. */
const size = { bigha_size_id: id.optional(), acres_per_bigha: factor.optional() };
type Size = { bigha_size_id?: number | undefined; acres_per_bigha?: string | undefined };
const onlyOne = (b: Size) => (b.bigha_size_id === undefined) !== (b.acres_per_bigha === undefined);
const onlyOneMessage = "Send either bigha_size_id or acres_per_bigha.";

async function factorFor(body: Size) {
  if (body.acres_per_bigha !== undefined) return { acresPerBigha: body.acres_per_bigha, bighaSizeId: null };
  const found = await db.bighaSize.findUnique({ where: { id: body.bigha_size_id! } });
  if (!found) throw new ApiError(422, "UNKNOWN_BIGHA_SIZE", "Choose a bigha size from the list.");
  return { acresPerBigha: found.acresPerBigha, bighaSizeId: found.id };
}

districtsRouter.get("/", requireRole("OWNER", "MANAGER", "OPERATOR", "MECHANIC", "FARMER"), async (_req, res) => {
  const districts = await db.district.findMany({ orderBy: [{ state: "asc" }, { name: "asc" }] });
  res.json({ items: districts.map(publicDistrict) });
});

districtsRouter.post("/", requireRole("OWNER"), async (req, res) => {
  const body = z.strictObject({ state: text(100), name: text(100), ...size }).refine(onlyOne, onlyOneMessage).parse(req.body);
  const district = await db.district.create({ data: { state: body.state, name: body.name, ...(await factorFor(body)) } });
  res.status(201).json(publicDistrict(district));
});

districtsRouter.patch("/:id", requireRole("OWNER"), async (req, res) => {
  const where = { id: id.parse(req.params.id) };
  const body = z.strictObject(size).refine(onlyOne, onlyOneMessage).parse(req.body);
  if (!(await db.district.findUnique({ where }))) throw new ApiError(404, "NOT_FOUND", "District not found.");
  res.json(publicDistrict(await db.district.update({ where, data: await factorFor(body) })));
});
