import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { logActivity } from "../lib/activity.js";
import { ApiError } from "../lib/errors.js";
import {
  addField, changeField, checkDistrict, districtId, farmerProfile, farmerSummary, fieldBody, fieldChanges, publicField,
  village, withDetails,
} from "../lib/farmers.js";
import { email, personName, phone, text } from "../lib/identity.js";
import { id, page, paged, pageQuery } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";

/** Farmer records, kept by the office. */
export const farmersRouter = Router();
farmersRouter.use(requireRole("OWNER", "MANAGER"));

const farmerBody = z.strictObject({ name: personName, phone, village, district_id: districtId });
const farmerChanges = farmerBody.partial().refine((b) => Object.keys(b).length > 0, "Send at least one change.");
const listQuery = pageQuery.extend({ search: text(100).optional() });

async function findFarmer(rawId: unknown) {
  const farmer = await db.farmer.findUnique({ where: { id: id.parse(rawId) }, include: withDetails });
  if (!farmer) throw new ApiError(404, "NOT_FOUND", "Farmer not found.");
  return farmer;
}

farmersRouter.get("/", async (req, res) => {
  const { search, ...paging } = listQuery.parse(req.query);
  // Staff may type a phone number with spaces or +91.
  const digits = search && /^[\d\s+()-]+$/.test(search) ? search.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "") : "";
  const contains = { contains: search, mode: "insensitive" } as const;
  const where = search ? { OR: [{ name: contains }, { village: contains }, ...(digits ? [{ phone: { contains: digits } }] : [])] } : {};
  const farmers = await db.farmer.findMany({ where, include: withDetails, ...page(paging) });
  res.json(paged(farmers, paging.limit, farmerSummary));
});

farmersRouter.post("/", async (req, res) => {
  const { district_id, ...body } = farmerBody.parse(req.body);
  await checkDistrict(district_id);
  const farmer = await db.$transaction(async (tx) => {
    const made = await tx.farmer.create({ data: { ...body, districtId: district_id }, include: withDetails });
    await logActivity(tx, currentAuth(req).user.id, "farmers/add", made.id, made.name);
    return made;
  });
  res.status(201).json(farmerProfile(farmer));
});

farmersRouter.get("/:id", async (req, res) => {
  res.json(farmerProfile(await findFarmer(req.params.id)));
});

farmersRouter.patch("/:id", async (req, res) => {
  const { district_id, ...body } = farmerChanges.parse(req.body);
  const { id, name } = await findFarmer(req.params.id);
  if (district_id) await checkDistrict(district_id);
  const farmer = await db.$transaction(async (tx) => {
    await logActivity(tx, currentAuth(req).user.id, "farmers/change", id, `${name}: ${Object.keys(req.body).join(", ").replace("district_id", "district")}`);
    return tx.farmer.update({ where: { id }, data: { ...body, districtId: district_id }, include: withDetails });
  });
  res.json(farmerProfile(farmer));
});

farmersRouter.post("/:id/fields", async (req, res) => {
  const body = fieldBody.parse(req.body);
  res.status(201).json(publicField(await addField(await findFarmer(req.params.id), body)));
});

farmersRouter.patch("/:id/fields/:fieldId", async (req, res) => {
  const body = fieldChanges.parse(req.body);
  res.json(publicField(await changeField(await findFarmer(req.params.id), id.parse(req.params.fieldId), body)));
});

/** Staff confirm by phone that the account belongs to this farmer, because phone numbers are not verified by SMS. */
farmersRouter.post("/:id/account", async (req, res) => {
  const body = z.strictObject({ email }).parse(req.body);
  const farmer = await findFarmer(req.params.id);
  const user = await db.user.findUnique({ where: { email: body.email }, include: { farmer: true } });
  if (!user || user.role !== "FARMER") throw new ApiError(404, "NOT_FOUND", "No farmer account uses this email.");
  if (user.farmer) throw new ApiError(409, "ALREADY_LINKED", "This account already has a farmer record.");
  const { count } = await db.farmer.updateMany({ where: { id: farmer.id, userId: null }, data: { userId: user.id } });
  if (!count) throw new ApiError(409, "ALREADY_LINKED", "This farmer record already has an account.");
  res.json(farmerProfile(await findFarmer(farmer.id)));
});
