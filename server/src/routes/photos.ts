import express, { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { recordId } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { FIELD_WORK, checkStatus, checkVersion, lockJob, visibleTo } from "../lib/work.js";

/** Photos of finished fields. Only people who can see the job can see its photos. */
export const photosRouter = Router();

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS = 10; // per job, so retakes cannot fill the database

const photoBody = z.strictObject({
  filename: z.string().trim().min(1).max(255).regex(/^[^\p{Cc}/\\]*$/u, "Send only the file name."),
  content_base64: z.string().min(1),
});

/** Trusts the first bytes of the file, not its name. */
function imageType(content: Buffer) {
  if (content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

photosRouter.post("/:id/photos", requireRole(...FIELD_WORK), express.json({ limit: "7mb" }), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = photoBody.parse(req.body);
  const content = Buffer.from(body.content_base64, "base64");
  if (content.length > MAX_BYTES) throw new ApiError(413, "TOO_LARGE", "The photo is larger than 5 MB.");
  const contentType = imageType(content);
  if (!contentType || content.toString("base64") !== body.content_base64) {
    throw new ApiError(422, "BAD_PHOTO", "Send a JPEG or PNG photo as base64.");
  }
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const job = await lockJob(tx, user, id);
    return once(tx, req, `jobs/${id}/photos`, body, 201, async () => {
      checkVersion(req, job);
      checkStatus(job, "RUNNING");
      if (job.photos.length >= MAX_PHOTOS) throw new ApiError(409, "TOO_MANY_PHOTOS", `A job can have ${MAX_PHOTOS} photos.`);
      const photo = await tx.jobPhoto.create({
        data: { jobId: id, filename: body.filename, contentType, content: new Uint8Array(content), uploadedById: user.id },
        omit: { content: true },
      });
      const { version } = await tx.job.update({ where: { id }, data: { version: { increment: 1 } }, select: { version: true } });
      return { id: photo.id, job_id: id, filename: photo.filename, content_type: contentType, version };
    });
  }, { timeout: 20_000 }); // a full-size photo can be slow to save
  res.status(reply.status).json(reply.body);
});

photosRouter.get("/:id/photos/:photoId", requireRole(...FIELD_WORK), async (req, res) => {
  const photo = await db.jobPhoto.findFirst({
    where: {
      id: recordId.parse(req.params.photoId),
      job: { id: recordId.parse(req.params.id), booking: visibleTo(currentAuth(req).user) },
    },
  });
  if (!photo) throw new ApiError(404, "NOT_FOUND", "Photo not found.");
  res.type(photo.contentType).send(Buffer.from(photo.content));
});
