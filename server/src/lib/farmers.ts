/** Rules shared by the staff routes and the farmer's own routes. */
import { z } from "zod";
import { db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import type { District, Farmer, Field } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";
import { text } from "./identity.js";
import { decimal, id } from "./input.js";

export const village = text(100);
export const fieldBody = z.strictObject({ name: text(100).optional(), crop: text(50), input_area: decimal(5, 2), unit: z.enum(["bigha", "acre"]) });
export const fieldChanges = fieldBody.partial().refine((b) => Object.keys(b).length > 0, "Send at least one change.");
export const districtId = id;

export const withDetails = { district: true, fields: { orderBy: { id: "asc" } } } as const;
export type FarmerDetails = Farmer & { district: District; fields: Field[] };

export async function checkDistrict(districtId: number) {
  const district = await db.district.findUnique({ where: { id: districtId } });
  if (!district) throw new ApiError(422, "UNKNOWN_DISTRICT", "Choose a district from the list.");
  return district;
}

export function toAcres(area: Prisma.Decimal, unit: "BIGHA" | "ACRE", district: District) {
  const acresPerUnit = unit === "ACRE" ? new Prisma.Decimal(1) : district.acresPerBigha;
  if (!acresPerUnit) throw new ApiError(422, "BIGHA_NOT_SET", "The bigha size of this district is not set yet. Use acres.");
  const areaAcres = area.mul(acresPerUnit).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  if (areaAcres.isZero()) throw new ApiError(422, "AREA_TOO_SMALL", "The field must be at least 0.01 acre.");
  return { inputArea: area, unit, acresPerUnit, areaAcres };
}

export function addField(farmer: FarmerDetails, body: z.infer<typeof fieldBody>) {
  const area = toAcres(new Prisma.Decimal(body.input_area), body.unit === "acre" ? "ACRE" : "BIGHA", farmer.district);
  return db.field.create({ data: { farmerId: farmer.id, name: body.name, crop: body.crop, ...area } });
}

/** Only a new area or unit is converted again. A new crop keeps the saved factor. */
export function changeField(farmer: FarmerDetails, fieldId: number, body: z.infer<typeof fieldChanges>) {
  const field = farmer.fields.find((f) => f.id === fieldId); // so nobody reaches another farmer's field
  if (!field) throw new ApiError(404, "NOT_FOUND", "Field not found.");
  const unit = body.unit === undefined ? field.unit : body.unit === "acre" ? "ACRE" : "BIGHA";
  const area = body.input_area === undefined ? field.inputArea : new Prisma.Decimal(body.input_area);
  const changed = unit !== field.unit || !area.equals(field.inputArea);
  return db.field.update({
    where: { id: field.id },
    data: { name: body.name, crop: body.crop, ...(changed && toAcres(area, unit, farmer.district)) },
  });
}

export const publicDistrict = (d: District) => ({
  id: d.id,
  state: d.state,
  name: d.name,
  acres_per_bigha: d.acresPerBigha?.toString() ?? null,
  bigha_size_id: d.bighaSizeId,
});
export const publicField = (f: Field) => ({
  id: f.id,
  name: f.name,
  crop: f.crop,
  input_area: f.inputArea.toString(),
  unit: f.unit.toLowerCase(),
  acres_per_unit: f.acresPerUnit.toString(),
  area_acres: f.areaAcres.toFixed(2),
});
export const farmerSummary = (f: FarmerDetails) => ({
  id: f.id,
  name: f.name,
  phone: f.phone,
  village: f.village,
  district: publicDistrict(f.district),
  has_account: f.userId !== null,
  field_count: f.fields.length,
  total_acres: f.fields.reduce((sum, x) => sum.add(x.areaAcres), new Prisma.Decimal(0)).toFixed(2),
});
export const farmerProfile = (f: FarmerDetails) => ({ ...farmerSummary(f), fields: f.fields.map(publicField) });
