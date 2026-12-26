import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { Basis, OtherRate, ServiceRate } from "../generated/prisma/client.js";
import { logActivity } from "../lib/activity.js";
import { service } from "../lib/bookings.js";
import { decimal } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";

/** Standard prices. A change applies to new bookings only. */
export const ratesRouter = Router();
const view = (r: ServiceRate | OtherRate) => ({ service: r.service.toLowerCase(), basis: r.basis.toLowerCase(), rate: r.rate.toFixed(2), confirmed: r.confirmed });

ratesRouter.get("/", requireRole("OWNER", "MANAGER", "FARMER"), async (_req, res) => {
  const [usual, others] = await Promise.all([db.serviceRate.findMany({ orderBy: { service: "asc" } }), db.otherRate.findMany({ orderBy: { basis: "asc" } })]);
  const othersOf = Map.groupBy(others, (o) => o.service);
  res.json({ items: usual.map((r) => ({ ...view(r), others: (othersOf.get(r.service) ?? []).map(view) })) });
});

ratesRouter.patch("/:service", requireRole("OWNER"), async (req, res) => {
  const { rate, basis } = z.strictObject({ rate: decimal(7, 2), basis: z.enum(["hour", "acre", "week", "month"]).transform((b) => b.toUpperCase() as Basis).optional() }).parse(req.body);
  const where = { service: service.parse(req.params.service) };
  const saved = await db.$transaction(async (tx) => {
    const usual = await tx.serviceRate.findUniqueOrThrow({ where });
    const other = basis && basis !== usual.basis ? { service_basis: { ...where, basis } } : null; // without a basis, the usual price
    const old = other ? await tx.otherRate.findUniqueOrThrow({ where: other }) : usual;
    await logActivity(tx, currentAuth(req).user.id, "rates/change", null, `${where.service.toLowerCase().replaceAll("_", " ")}${other ? ` by the ${basis!.toLowerCase()}` : ""}: ₹${old.rate.toFixed(2)} to ₹${rate}`);
    if (other) return tx.otherRate.update({ where: other, data: { rate, confirmed: true } });
    return tx.serviceRate.update({ where, data: { rate, confirmed: true } });
  });
  res.json(view(saved));
});
