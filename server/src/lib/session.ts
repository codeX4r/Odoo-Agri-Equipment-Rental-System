import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { parseCookie } from "cookie";
import type { Request, RequestHandler, Response } from "express";
import { db } from "../db.js";
import { env } from "../env.js";
import type { Role, User } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";

const production = env.NODE_ENV === "production";
export const COOKIE = production ? "__Host-dharti_session" : "dharti_session";
const LIFETIME_MS = 12 * 60 * 60 * 1000; // one working day
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: production, path: "/" } as const;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const csrfFor = (token: string) => sha256(`csrf:${token}`);

export type Auth = { user: User; tokenHash: string; csrfToken: string; expiresAt: Date };
declare global {
  namespace Express {
    interface Request {
      auth?: Auth;
    }
  }
}

export async function startSession(res: Response, userId: number) {
  const token = randomBytes(32).toString("base64url");
  await db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await db.session.create({ data: { tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + LIFETIME_MS) } });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: LIFETIME_MS });
  return csrfFor(token);
}

export async function endSession(res: Response, tokenHash: string) {
  await db.session.deleteMany({ where: { tokenHash } });
  res.clearCookie(COOKIE, cookieOptions);
}

function sameText(a: string, b: string) {
  return a.length === b.length && timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
}

const readSession = (tokenHash: string) => db.session.findUnique({ where: { tokenHash }, include: { user: true } });
/** One page asks for many things at once. Those requests share one read, and nothing is kept after it, so signing out still works at once. */
const reading = new Map<string, ReturnType<typeof readSession>>();
function sessionOf(token: string) {
  const tokenHash = sha256(token);
  const known = reading.get(tokenHash);
  if (known) return known;
  const read = readSession(tokenHash);
  reading.set(tokenHash, read);
  const done = () => void reading.delete(tokenHash);
  read.then(done, done);
  return read;
}

async function authenticate(req: Request) {
  const token = parseCookie(req.headers.cookie ?? "")[COOKIE];
  const session = token ? await sessionOf(token) : null;
  if (!token || !session || session.expiresAt <= new Date() || !session.user.active) {
    throw new ApiError(401, "NOT_SIGNED_IN", "Please sign in.");
  }
  const csrfToken = csrfFor(token);
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !sameText(req.get("X-CSRF-Token") ?? "", csrfToken)) {
    throw new ApiError(403, "BAD_CSRF_TOKEN", "Please reload the page and try again.");
  }
  const account = req.get("X-Portal-Account");
  if (account !== undefined && account !== session.user.role.toLowerCase() + ":" + session.user.id) {
    throw new ApiError(403, "ACCOUNT_CHANGED", "Sign in with the original account.");
  }
  const operator = req.get("X-Operator-Id");
  if (operator !== undefined && (session.user.role !== "OPERATOR" || operator !== String(session.user.id))) {
    throw new ApiError(403, "ACCOUNT_CHANGED", "Sign in as the operator who saved this work.");
  }
  req.auth = { user: session.user, tokenHash: session.tokenHash, csrfToken, expiresAt: session.expiresAt };
  return req.auth;
}

/** Signed in, even with a temporary password. Only for viewing yourself, changing password and signing out. */
export const requireSession: RequestHandler = async (req, _res, next) => {
  await authenticate(req);
  next();
};

/** Signed in with one of these roles. Use this on every business route. */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  async (req, _res, next) => {
    const { user } = await authenticate(req);
    if (user.mustChangePassword) throw new ApiError(403, "PASSWORD_CHANGE_REQUIRED", "Set a new password first.");
    if (!roles.includes(user.role)) throw new ApiError(403, "NOT_ALLOWED", "Your role cannot do this.");
    next();
  };

export function currentAuth(req: Request) {
  if (!req.auth) throw new Error("Route is missing requireSession or requireRole");
  return req.auth;
}

export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  phone: u.phone,
  email: u.email,
  role: u.role.toLowerCase(),
  active: u.active,
  must_change_password: u.mustChangePassword,
});
