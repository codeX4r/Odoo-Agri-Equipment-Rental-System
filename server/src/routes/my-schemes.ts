import { Router } from "express";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { today } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { checked, CHECKED_ON } from "../schemes/checked.js";
import { addressOf, schemePage } from "../schemes/vikaspedia.js";

export const mySchemesRouter = Router();

/** Open central schemes, and those of the state the farmer lives in. Nothing about the farmer leaves our server. */
mySchemesRouter.get("/", requireRole("FARMER"), async (req, res) => {
  const farmer = await db.farmer.findUnique({ where: { userId: currentAuth(req).user.id }, select: { district: { select: { state: true } } } });
  if (!farmer) throw new ApiError(404, "PROFILE_MISSING", "Add your phone number and village first.");
  const { state } = farmer.district;
  const day = today();
  const open = checked.filter((s) => s.until >= day && (s.state === null || s.state.toLowerCase() === state.trim().toLowerCase()));
  const items = await Promise.all(
    open.map(async ({ key, state, until, page, site }) => ({
      key, level: state ? "state" : "central", open_until: until, site,
      page: page ? addressOf(page) : null, details: page ? await schemePage(page) : null,
    })),
  );
  res.set("Cache-Control", "private, no-store").json({ state, checked_on: CHECKED_ON, items });
});
