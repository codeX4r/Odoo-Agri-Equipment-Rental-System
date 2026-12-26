import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { logActivity } from "../lib/activity.js";
import { text } from "../lib/identity.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { ApiError } from "../lib/errors.js";
import { DEFAULT_TRAVEL_MINUTES, villageKey } from "../lib/travel.js";
import { OFFICE } from "../lib/work.js";

/** How far each village is from the yard. New bookings hold the machine for the drive there and back. */
export const villagesRouter = Router();
villagesRouter.use(requireRole(...OFFICE));

villagesRouter.get("/", async (_req, res) => {
  const [farmers, times, pairs] = await Promise.all([db.farmer.groupBy({ by: ["village"], _count: true, orderBy: { village: "asc" } }), db.village.findMany(), db.villageDrive.findMany({ orderBy: [{ fromKey: "asc" }, { toKey: "asc" }] })]);
  const villages = new Map<string, { name: string; farmers: number }>();
  for (const f of farmers) {
    const seen = villages.get(villageKey(f.village));
    if (seen) seen.farmers += f._count;
    else villages.set(villageKey(f.village), { name: f.village, farmers: f._count });
  }
  const minutes = new Map(times.map((t) => [t.key, t.travelMinutes]));
  res.json({
    default_minutes: DEFAULT_TRAVEL_MINUTES,
    items: [...villages].map(([key, v]) => ({ ...v, travel_minutes: minutes.get(key) ?? null })),
    drives: pairs.map((p) => ({ from: villages.get(p.fromKey)?.name ?? p.fromKey, to: villages.get(p.toKey)?.name ?? p.toKey, minutes: p.minutes })),
  });
});

villagesRouter.put("/", async (req, res) => {
  const { name, travel_minutes } = z.strictObject({ name: text(100), travel_minutes: z.int().min(0).max(240) }).parse(req.body);
  const key = villageKey(name);
  await db.$transaction(async (tx) => {
    await tx.village.upsert({ where: { key }, update: { travelMinutes: travel_minutes }, create: { key, travelMinutes: travel_minutes } });
    await logActivity(tx, currentAuth(req).user.id, "villages/travel", null, `${name}: ${travel_minutes} minutes`);
  });
  res.json({ name, travel_minutes });
});

/** The drive between two villages. Without one a machine is planned through the yard. `null` removes it. */
villagesRouter.put("/drive", async (req, res) => {
  const { from, to, minutes } = z.strictObject({ from: text(100), to: text(100), minutes: z.int().min(0).max(240).nullable() }).parse(req.body);
  const [fromKey, toKey] = [villageKey(from), villageKey(to)].sort() as [string, string];
  if (fromKey === toKey) throw new ApiError(422, "SAME_VILLAGE", "Choose two different villages.");
  await db.$transaction(async (tx) => {
    if (minutes === null) await tx.villageDrive.deleteMany({ where: { fromKey, toKey } });
    else await tx.villageDrive.upsert({ where: { fromKey_toKey: { fromKey, toKey } }, update: { minutes }, create: { fromKey, toKey, minutes } });
    await logActivity(tx, currentAuth(req).user.id, "villages/travel", null, `${from} to ${to}: ${minutes === null ? "removed" : `${minutes} minutes`}`);
  });
  res.json({ from, to, minutes });
});
