import express, { Router } from "express";
import { db } from "../db.js";
import { redis } from "../redis.js";
import { authRouter } from "./auth.js";
import { bighaSizesRouter } from "./bigha-sizes.js";
import { bookingsRouter } from "./bookings.js";
import { districtsRouter } from "./districts.js";
import { farmersRouter } from "./farmers.js";
import { fuelRouter } from "./fuel.js";
import { hoursRouter } from "./hours.js";
import { jobsRouter } from "./jobs.js";
import { leaveRouter } from "./leave.js";
import { mechanicRouter } from "./mechanic.js";
import { myFarmerRouter } from "./my-farmer.js";
import { photosRouter } from "./photos.js";
import { usersRouter } from "./users.js";

/** Everything under /api/v1. Add new routes here. A change that breaks existing clients belongs in a v2 router. */
export const v1 = Router();
v1.use("/jobs", photosRouter); // before the 100 KB limit, because it accepts larger bodies after checking the session
v1.use(express.json({ limit: "100kb" }));

v1.get("/health", async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error("Database check failed", err);
    res.status(503).json({ status: "database_unavailable" });
    return;
  }
  if (!redis.isReady) {
    res.status(503).json({ status: "redis_unavailable" });
    return;
  }
  res.json({ status: "ok" });
});

v1.use("/auth", authRouter);
v1.use("/users", usersRouter);
v1.use("/bigha-sizes", bighaSizesRouter);
v1.use("/districts", districtsRouter);
v1.use("/farmers", farmersRouter);
v1.use("/me/farmer", myFarmerRouter);
v1.use("/mechanic", mechanicRouter);
v1.use("/bookings", bookingsRouter);
v1.use("/jobs", jobsRouter);
v1.use("/leave", leaveRouter);
v1.use("/fuel", fuelRouter);
v1.use("/hours", hoursRouter);
