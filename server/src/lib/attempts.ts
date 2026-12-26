import { createHash } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redis } from "../redis.js";
import { ApiError } from "./errors.js";

/** Without the counters, passwords could be guessed freely, so refuse instead of continuing. */
const needsRedis: RequestHandler = (_req, _res, next) => {
  if (!redis.isReady) throw new ApiError(503, "SERVICE_UNAVAILABLE", "Please try again in a few minutes.");
  next();
};

const attemptLimit = (name: string, limit: number, key: (req: Request) => string, count: "failures" | "all") =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    keyGenerator: key,
    store: new RedisStore({ prefix: `dharti:attempts:${name}:`, sendCommand: (...args) => redis.sendCommand(args) }),
    skipSuccessfulRequests: count === "failures",
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many attempts. Try again in 15 minutes.");
    },
  });

const ip = (req: Request) => ipKeyGenerator(req.ip ?? "");
/** Hashed, so Redis holds no email addresses and every key is short. */
const ipAndEmail = (req: Request) =>
  createHash("sha256").update(`${ip(req)}|${String(req.body?.email ?? "").trim().toLowerCase()}`).digest("hex");

export const loginLimits = [
  needsRedis,
  attemptLimit("login-ip", 50, ip, "failures"), // an office shares one address
  attemptLimit("login-email", 5, ipAndEmail, "failures"),
];
/** The public request form needs no account, so one address can only send a few. */
export const requestLimits = [needsRedis, attemptLimit("request-ip", 20, ip, "all")];
export const registerLimits = [needsRedis, attemptLimit("register-ip", 50, ip, "all")];
