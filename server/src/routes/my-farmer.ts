import { Router, type Request } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import {
  addField, changeField, checkDistrict, districtId, farmerProfile, fieldBody, fieldChanges, publicField, village, withDetails,
} from "../lib/farmers.js";
import { personName, phone } from "../lib/identity.js";
import { id } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";

/** The signed-in farmer's own record. No route takes a farmer ID, so nobody can ask for someone else's. */
export const myFarmerRouter = Router();
myFarmerRouter.use(requireRole("FARMER"));

const profileBody = z.strictObject({ phone, village, district_id: districtId });
// Staff recognise callers by phone, so only staff can change it.
const profileChanges = z
  .strictObject({ name: personName, village, district_id: districtId })
  .partial()
  .refine((b) => Object.keys(b).length > 0, "Send at least one change.");

async function myFarmer(req: Request) {
  const farmer = await db.farmer.findUnique({ where: { userId: currentAuth(req).user.id }, include: withDetails });
  if (!farmer) throw new ApiError(404, "PROFILE_MISSING", "Add your phone number and village first.");
  return farmer;
}

myFarmerRouter.get("/", async (req, res) => {
  res.json(farmerProfile(await myFarmer(req)));
});

myFarmerRouter.post("/", async (req, res) => {
  const { district_id, ...body } = profileBody.parse(req.body);
  const { user } = currentAuth(req);
  if (await db.farmer.findUnique({ where: { userId: user.id } })) {
    throw new ApiError(409, "PROFILE_EXISTS", "You already have a profile.");
  }
  await checkDistrict(district_id);
  // Never link by phone alone: anyone could type another farmer's number and see their record.
  if (await db.farmer.findUnique({ where: { phone: body.phone } })) {
    throw new ApiError(409, "PHONE_KNOWN", "This phone number is already saved with us. Call the office to connect your account.");
  }
  const farmer = await db.farmer.create({
    data: { ...body, name: user.name, userId: user.id, districtId: district_id },
    include: withDetails,
  });
  res.status(201).json(farmerProfile(farmer));
});

myFarmerRouter.patch("/", async (req, res) => {
  const { district_id, ...body } = profileChanges.parse(req.body);
  const { id } = await myFarmer(req);
  if (district_id) await checkDistrict(district_id);
  res.json(farmerProfile(await db.farmer.update({ where: { id }, data: { ...body, districtId: district_id }, include: withDetails })));
});

myFarmerRouter.post("/fields", async (req, res) => {
  const body = fieldBody.parse(req.body);
  res.status(201).json(publicField(await addField(await myFarmer(req), body)));
});

myFarmerRouter.patch("/fields/:fieldId", async (req, res) => {
  const body = fieldChanges.parse(req.body);
  res.json(publicField(await changeField(await myFarmer(req), id.parse(req.params.fieldId), body)));
});
