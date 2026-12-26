import express, { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { env } from "../env.js";
import { ApiError } from "../lib/errors.js";
import { phone, text } from "../lib/identity.js";
import { isSigned } from "../lib/signature.js";

/** Missed calls from the phone provider. No session: the signature proves who is calling. */
export const telephonyRouter = Router();

const body = z.object({ provider_event_id: text(200), business_number: phone, caller_number: phone, occurred_at: z.iso.datetime({ offset: true }) });

telephonyRouter.post("/missed-calls", express.raw({ type: () => true, limit: "20kb" }), async (req, res) => {
  if (!env.TELEPHONY_SECRET || !env.TELEPHONY_NUMBER) throw new ApiError(503, "TELEPHONY_OFF", "Missed calls are not connected.");
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!isSigned(env.TELEPHONY_SECRET, req.get("X-Timestamp") ?? "", raw, req.get("X-Signature") ?? "")) throw new ApiError(401, "BAD_SIGNATURE", "The signature is wrong or too old.");
  let sent: unknown;
  try {
    sent = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new ApiError(400, "BAD_JSON", "The request is not valid JSON.");
  }
  const call = body.parse(sent);
  if (call.business_number !== env.TELEPHONY_NUMBER) throw new ApiError(403, "WRONG_NUMBER", "This number is not ours.");
  // A clock that is ahead must not give anyone a place later in the queue, or earlier than now.
  const receivedAt = new Date(Math.min(Date.parse(call.occurred_at), Date.now()));
  // The provider sends an event again when our answer got lost. The unique number keeps one request.
  const { count } = await db.request.createMany({ data: [{ channel: "MISSED_CALL", phone: call.caller_number, receivedAt, externalId: call.provider_event_id }], skipDuplicates: true });
  const saved = await db.request.findUniqueOrThrow({ where: { externalId: call.provider_event_id } });
  if (saved.phone !== call.caller_number) throw new ApiError(409, "EVENT_CHANGED", "This event was already sent with another number.");
  res.status(count ? 201 : 200).json({ request_id: saved.id, status: saved.status === "NEW" || saved.status === "CALLBACK" ? "open" : saved.status.toLowerCase() });
});
