import cors from "cors";
import express from "express";
import helmet from "helmet";
import { db } from "./db.js";
import { env } from "./env.js";
import { redis } from "./redis.js";
import { errorHandler, notFound } from "./lib/errors.js";
import { authRouter } from "./routes/auth.js";
import { usersRouter } from "./routes/users.js";
import { mechanicRouter } from "./routes/mechanic.js";

export const app = express();
app.set("trust proxy", env.TRUST_PROXY);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: "100kb" }));
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.get("/health", async (_req, res) => {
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
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/users", usersRouter);
app.use("/api/v1/mechanic", mechanicRouter);

app.use(notFound);
app.use(errorHandler);
