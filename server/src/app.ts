import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./env.js";
import { errorHandler, notFound } from "./lib/errors.js";
import { v1 } from "./routes/v1.js";

export const app = express();
app.set("trust proxy", env.TRUST_PROXY);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/v1", v1);
app.use(notFound);
app.use(errorHandler);
