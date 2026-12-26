import cors from "cors";
import express, { Router } from "express";
import helmet from "helmet";
import { db } from "./db.js";
import { env } from "./env.js";
import { redis } from "./redis.js";
import { errorHandler, notFound } from "./lib/errors.js";
import { authRouter } from "./routes/auth.js";
import { bookingsRouter } from "./routes/bookings.js";
import { fuelRouter } from "./routes/fuel.js";
import { hoursRouter } from "./routes/hours.js";
import { jobsRouter } from "./routes/jobs.js";
import { leaveRouter } from "./routes/leave.js";
import { photosRouter } from "./routes/photos.js";
import { usersRouter } from "./routes/users.js";

export const app = express();
app.set("trust proxy", env.TRUST_PROXY);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

/** Every endpoint goes on this router, so all of them start with /api/v1. */
const v1 = Router();
app.use("/api/v1", v1);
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
v1.use("/bookings", bookingsRouter);
v1.use("/jobs", jobsRouter);
v1.use("/leave", leaveRouter);
v1.use("/fuel", fuelRouter);
v1.use("/hours", hoursRouter);

app.use(notFound);
app.use(errorHandler);
