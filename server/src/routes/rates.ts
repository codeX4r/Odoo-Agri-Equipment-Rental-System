import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { ServiceRate } from "../generated/prisma/client.js";
import { logActivity } from "../lib/activity.js";
import { service } from "../lib/bookings.js";
import { decimal } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";

/** Standard prices. A change applies to new bookings only. */
export const ratesRouter = Router();
const view = (r: ServiceRate) => ({ service: r.service.toLowerCase(), basis: r.basis.toLowerCase(), rate: r.rate.toFixed(2), confirmed: r.confirmed });

ratesRouter.get("/", requireRole("OWNER", "MANAGER", "FARMER"), async (_req, res) => {
  res.json({ items: (await db.serviceRate.findMany({ orderBy: { service: "asc" } })).map(view) });
});

ratesRouter.patch("/:service", requireRole("OWNER"), async (req, res) => {
  const { rate } = z.strictObject({ rate: decimal(7, 2) }).parse(req.body);
  const where = { service: service.parse(req.params.service) };
  const saved = await db.$transaction(async (tx) => {
    const old = await tx.serviceRate.findUniqueOrThrow({ where });
    await logActivity(tx, currentAuth(req).user.id, "rates/change", null, `${where.service.toLowerCase().replaceAll("_", " ")}: ₹${old.rate.toFixed(2)} to ₹${rate}`);
    return tx.serviceRate.update({ where, data: { rate, confirmed: true } });
  });
  res.json(view(saved));
});
