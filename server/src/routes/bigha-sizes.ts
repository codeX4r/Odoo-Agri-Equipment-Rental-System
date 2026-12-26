import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { text } from "../lib/identity.js";
import { decimal } from "../lib/input.js";
import { requireRole } from "../lib/session.js";

/** Researched bigha sizes by state and area. Read only: a new size arrives with a migration and its source. */
export const bighaSizesRouter = Router();
const query = z.object({ state: text(100).optional(), bigha: decimal(5, 2).optional() });

bighaSizesRouter.get("/", requireRole("OWNER", "MANAGER", "OPERATOR", "MECHANIC", "FARMER"), async (req, res) => {
  const { state, bigha } = query.parse(req.query);
  const sizes = await db.bighaSize.findMany({
    where: state ? { state: { equals: state, mode: "insensitive" } } : {},
    orderBy: [{ state: "asc" }, { id: "asc" }],
  });
  res.json({
    items: sizes.map((s) => ({
      id: s.id,
      state: s.state,
      area: s.area,
      square_feet: s.squareFeet.toString(),
      acres_per_bigha: s.acresPerBigha.toString(),
      reliability: s.reliability.toLowerCase(),
      note: s.note,
      source_url: s.sourceUrl,
      ...(bigha && { acres: s.acresPerBigha.mul(bigha).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2) }),
    })),
  });
});
