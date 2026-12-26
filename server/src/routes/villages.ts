import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { logActivity } from "../lib/activity.js";
import { text } from "../lib/identity.js";
import { DEFAULT_TRAVEL_MINUTES } from "../lib/machines.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { villageKey } from "../lib/travel.js";
import { OFFICE } from "../lib/work.js";

/** How far each village is from the yard. New bookings hold the machine for the drive there and back. */
export const villagesRouter = Router();
villagesRouter.use(requireRole(...OFFICE));

villagesRouter.get("/", async (_req, res) => {
  const [farmers, times] = await Promise.all([db.farmer.groupBy({ by: ["village"], _count: true, orderBy: { village: "asc" } }), db.village.findMany()]);
  const villages = new Map<string, { name: string; farmers: number }>();
  for (const f of farmers) {
    const seen = villages.get(villageKey(f.village));
    if (seen) seen.farmers += f._count;
    else villages.set(villageKey(f.village), { name: f.village, farmers: f._count });
  }
  res.json({
    default_minutes: DEFAULT_TRAVEL_MINUTES,
    items: [...villages].map(([key, v]) => ({ ...v, travel_minutes: times.find((t) => t.key === key)?.travelMinutes ?? null })),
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
