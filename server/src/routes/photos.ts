import { createHash } from "node:crypto";
import express, { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { ApiError } from "../lib/errors.js";
import { once } from "../lib/idempotency.js";
import { checkSnapshot } from "../lib/offline.js";
import { id as recordId } from "../lib/input.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { MAX_BYTES, imageType, readImage, saveImage } from "../lib/storage.js";
import { FIELD_WORK, checkStatus, checkVersion, lockJob, visibleTo } from "../lib/work.js";

/** Photos of finished fields. Only people who can see the job can see its photos. */
export const photosRouter = Router();

const MAX_PHOTOS = 10; // per job, so retakes cannot fill the storage

const photoBody = z.strictObject({
  filename: z.string().trim().min(1).max(255).regex(/^[^\p{Cc}/\\]*$/u, "Send only the file name."),
  content_base64: z.string().min(1),
});

photosRouter.post("/:id/photos", requireRole(...FIELD_WORK), express.json({ limit: "7mb" }), async (req, res) => {
  const id = recordId.parse(req.params.id);
  const body = photoBody.parse(req.body);
  const content = new Uint8Array(Buffer.from(body.content_base64, "base64"));
  if (content.length > MAX_BYTES) throw new ApiError(413, "TOO_LARGE", "The photo is larger than 5 MB.");
  const contentType = imageType(content)?.mime;
  if (!contentType || Buffer.from(content).toString("base64") !== body.content_base64) {
    throw new ApiError(422, "BAD_PHOTO", "Send a JPEG or PNG photo as base64.");
  }
  const { user } = currentAuth(req);
  const reply = await db.$transaction(async (tx) => {
    const job = await lockJob(tx, user, id);
    return once(tx, req, `jobs/${id}/photos`, body, 201, async () => {
      await checkSnapshot(tx, req, job.bookingId);
      checkVersion(req, job);
      checkStatus(job, "RUNNING");
      if (job.photos.length >= MAX_PHOTOS) throw new ApiError(409, "TOO_MANY_PHOTOS", `A job can have ${MAX_PHOTOS} photos.`);
      // If PUT succeeds but PostgreSQL rolls back, the same bytes retry at the same opaque key.
      const objectId = createHash("sha256").update(JSON.stringify([user.id, id, req.get("Idempotency-Key")])).update(content).digest("hex");
      const storageKey = await saveImage("jobs", content, objectId);
      const photo = await tx.jobPhoto.create({
        data: { jobId: id, filename: body.filename, contentType, storageKey, uploadedById: user.id },
      });
      const { version } = await tx.job.update({ where: { id }, data: { version: { increment: 1 } }, select: { version: true } });
      return { id: photo.id, job_id: id, filename: photo.filename, content_type: contentType, version };
    });
  }, { timeout: 40_000 }); // longer than the 30 seconds an upload may take
  res.status(reply.status).json(reply.body);
});

photosRouter.get("/:id/photos/:photoId", requireRole(...FIELD_WORK, "FARMER"), async (req, res) => {
  const photo = await db.jobPhoto.findFirst({
    where: {
      id: recordId.parse(req.params.photoId),
      job: { id: recordId.parse(req.params.id), booking: visibleTo(currentAuth(req).user) },
    },
  });
  if (!photo) throw new ApiError(404, "NOT_FOUND", "Photo not found.");
  res.type(photo.contentType).send(await readImage(photo.storageKey));
});
