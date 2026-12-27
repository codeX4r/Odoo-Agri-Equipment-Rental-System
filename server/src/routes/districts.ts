import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { logActivity } from "../lib/activity.js";
import { ApiError } from "../lib/errors.js";
import { publicDistrict } from "../lib/farmers.js";
import { text } from "../lib/identity.js";
import { decimal, id } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";

/** Every state with its districts, for the sign-up form. Public. */
export const placesRouter = Router();
placesRouter.get("/", async (_req, res) => {
  const places = new Map<string, { id: number; name: string }[]>();
  for (const { state, ...district } of await db.district.findMany({ select: { id: true, name: true, state: true }, orderBy: [{ state: "asc" }, { name: "asc" }] })) {
    places.set(state, [...(places.get(state) ?? []), district]);
  }
  res.set("Cache-Control", "public, max-age=3600").json({ items: Array.from(places, ([state, districts]) => ({ state, districts })) });
});

/** The districts we work with and their bigha sizes. Every role can read them. Only the owner can change them. */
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
  const districts = await db.district.findMany({
    where: { OR: [{ acresPerBigha: { not: null } }, { farmers: { some: {} } }] },
    orderBy: [{ state: "asc" }, { name: "asc" }],
  });
  res.json({ items: districts.map(publicDistrict) });
});

districtsRouter.post("/", requireRole("OWNER"), async (req, res) => {
  const body = z.strictObject({ state: text(100), name: text(100), ...size }).refine(onlyOne, onlyOneMessage).parse(req.body);
  const factorData = await factorFor(body);
  const district = await db.$transaction(async (tx) => {
    // India's districts are already saved without a size. Adding one of them sets it.
    const same = (value: string) => ({ equals: value, mode: "insensitive" as const });
    const unset = await tx.district.findFirst({ where: { state: same(body.state), name: same(body.name), acresPerBigha: null } });
    const made = unset
      ? await tx.district.update({ where: { id: unset.id }, data: factorData })
      : await tx.district.create({ data: { state: body.state, name: body.name, ...factorData } });
    await logActivity(tx, currentAuth(req).user.id, "districts/add", made.id, `${made.name}: 1 bigha = ${factorData.acresPerBigha} acre`);
    return made;
  });
  res.status(201).json(publicDistrict(district));
});

districtsRouter.patch("/:id", requireRole("OWNER"), async (req, res) => {
  const where = { id: id.parse(req.params.id) };
  const body = z.strictObject(size).refine(onlyOne, onlyOneMessage).parse(req.body);
  const old = await db.district.findUnique({ where });
  if (!old) throw new ApiError(404, "NOT_FOUND", "District not found.");
  const data = await factorFor(body);
  const saved = await db.$transaction(async (tx) => {
    await logActivity(tx, currentAuth(req).user.id, "districts/change", old.id, `${old.name}: 1 bigha = ${old.acresPerBigha ?? "not set"} to ${data.acresPerBigha} acre`);
    return tx.district.update({ where, data });
  });
  res.json(publicDistrict(saved));
});
