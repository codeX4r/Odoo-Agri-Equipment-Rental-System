import { createHash } from "node:crypto";
import type { Request } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { db } from "../db.js";
import { detailOf, logActivity } from "./activity.js";
import { ApiError } from "./errors.js";
import { currentAuth } from "./session.js";

export type Reply = { status: number; body: Prisma.JsonObject; replayed?: boolean };

/**
 * Runs `work` once per user, route and Idempotency-Key, and gives later retries the first answer.
 * Call it inside the write transaction, after checking access and locking the record. The lock makes
 * two copies of a request wait for each other, and the access check applies to retries too.
 * The change also goes in the activity log.
 */
export async function once(
  tx: Prisma.TransactionClient, req: Request, route: string, input: unknown, status: number, work: () => Promise<Prisma.JsonObject>,
): Promise<Reply> {
  const key = req.get("Idempotency-Key") ?? "";
  if (!/^[\x21-\x7e]{1,200}$/.test(key)) {
    throw new ApiError(422, "IDEMPOTENCY_KEY_REQUIRED", "Send a unique Idempotency-Key header of 1 to 200 characters.");
  }
  const userId = currentAuth(req).user.id;
  const snapshot = req.get("X-Work-Snapshot");
  const requestHash = createHash("sha256").update(JSON.stringify(snapshot ? [input, snapshot] : input)).digest("hex");
  const saved = await tx.idempotencyKey.findUnique({ where: { userId_route_key: { userId, route, key } } });
  if (saved) {
    if (saved.requestHash !== requestHash) {
      throw new ApiError(409, "IDEMPOTENCY_KEY_REUSED", "This Idempotency-Key was already used with different data.");
    }
    return { status: saved.status, body: saved.response as Prisma.JsonObject, replayed: true };
  }
  const body = await work();
  const inRoute = /\/(\d+)(?:\/|$)/.exec(route)?.[1];
  await logActivity(tx, userId, route.replace(/\d+/g, ":id"), inRoute ? Number(inRoute) : typeof body.id === "number" ? body.id : null, detailOf(input));
  await tx.idempotencyKey.create({ data: { userId, route, key, requestHash, status, response: body } });
  return { status, body };
}

/** A business write that is not tied to one locked record: copies of the request wait for each other on the user. */
export const writeOnce = (
  req: Request, route: string, input: unknown, status: number, work: (tx: Prisma.TransactionClient, userId: number) => Promise<Prisma.JsonObject>, timeout = 15_000,
): Promise<Reply> =>
  db.$transaction(async (tx) => {
    const userId = currentAuth(req).user.id;
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR NO KEY UPDATE`;
    return once(tx, req, route, input, status, () => work(tx, userId));
  }, { timeout });
