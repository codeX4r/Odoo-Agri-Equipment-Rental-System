import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { isPushService, pushKey } from "../lib/push.js";
import { currentAuth, requireRole } from "../lib/session.js";

/** A manager or mechanic turns on alerts for the phone they hold. */
export const pushRouter = Router();
pushRouter.use(requireRole("MANAGER", "MECHANIC"));

pushRouter.get("/", (_req, res) => {
  res.json({ key: pushKey });
});

const endpoint = z.string().max(1000).refine(isPushService, "This is not a browser's alert service.");
const key = z.string().regex(/^[\w-]{16,200}$/);
pushRouter.post("/", async (req, res) => {
  const body = z.object({ endpoint, keys: z.object({ p256dh: key, auth: key }) }).parse(req.body);
  if (!pushKey) throw new ApiError(503, "ALERTS_OFF", "Alerts are not set up.");
  // A shared phone belongs to whoever turned it on last.
  const data = { userId: currentAuth(req).user.id, ...body.keys };
  await db.pushSubscription.upsert({ where: { endpoint: body.endpoint }, update: data, create: { endpoint: body.endpoint, ...data } });
  res.status(201).json({ on: true });
});
pushRouter.post("/off", async (req, res) => {
  const body = z.object({ endpoint: z.string().max(1000) }).parse(req.body);
  await db.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: currentAuth(req).user.id } });
  res.json({ on: false });
});
