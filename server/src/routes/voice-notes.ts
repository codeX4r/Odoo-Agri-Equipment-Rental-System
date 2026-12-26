import express, { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { writeOnce } from "../lib/idempotency.js";
import { id as recordId } from "../lib/input.js";
import { requireRole } from "../lib/session.js";
import { MAX_BYTES, audioType, readFile, saveAudio } from "../lib/storage.js";
import { OFFICE } from "../lib/work.js";

/** The farmer's own words, kept with the request. */
export const voiceNotesRouter = Router();

voiceNotesRouter.post("/:id/voice", requireRole(...OFFICE), express.json({ limit: "7mb" }), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const { content_base64 } = z.strictObject({ content_base64: z.base64().min(1) }).parse(req.body);
  const content = new Uint8Array(Buffer.from(content_base64, "base64"));
  if (content.length > MAX_BYTES) throw new ApiError(413, "TOO_LARGE", "The voice note is larger than 5 MB.");
  const type = audioType(content);
  if (!type) throw new ApiError(422, "BAD_VOICE", "Send an OGG, OPUS, M4A, MP3, AMR or WEBM voice note.");
  const reply = await writeOnce(req, `requests/${id}/voice`, { content_base64 }, 201, async (tx) => {
    await tx.$queryRaw`SELECT id FROM requests WHERE id = ${id} FOR UPDATE`;
    const request = await tx.request.findUnique({ where: { id } });
    if (!request) throw new ApiError(404, "NOT_FOUND", "Request not found.");
    if (request.voiceKey) throw new ApiError(409, "ALREADY_EXISTS", "This request already has a voice note.");
    await tx.request.update({ where: { id }, data: { voiceKey: await saveAudio(content), voiceType: type.mime } });
    return { id, has_voice: true };
  }, 40_000);
  res.status(reply.status).json(reply.body);
});

voiceNotesRouter.get("/:id/voice", requireRole(...OFFICE), async (req, res) => {
  const request = await db.request.findUnique({ where: { id: recordId.parse(req.params.id) }, select: { voiceKey: true, voiceType: true } });
  if (!request?.voiceKey) throw new ApiError(404, "NOT_FOUND", "Voice note not found.");
  res.type(request.voiceType!).send(await readFile(request.voiceKey));
});
