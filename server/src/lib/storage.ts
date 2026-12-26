import { randomUUID } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { env } from "../env.js";
import { ApiError } from "./errors.js";

/** Photos in Cloudflare R2. The bucket is public, so names are random and the API never gives them out. */
const r2 = env.R2 && {
  client: new AwsClient({ accessKeyId: env.R2.accessKeyId, secretAccessKey: env.R2.secretAccessKey, service: "s3", region: "auto" }),
  bucket: `https://${env.R2.accountId}.r2.cloudflarestorage.com/${env.R2.bucket}`,
  publicUrl: env.R2.publicUrl,
};
export const MAX_BYTES = 5 * 1024 * 1024;

/** Looks at the bytes, because a file name or content type can lie. */
export function imageType(bytes: Uint8Array) {
  const starts = (...b: number[]) => b.every((x, i) => bytes[i] === x);
  if (starts(0xff, 0xd8, 0xff)) return { ext: "jpg", mime: "image/jpeg" };
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: "png", mime: "image/png" };
  return null;
}

async function send(method: "GET" | "PUT" | "DELETE", key: string, init: { body?: Uint8Array<ArrayBuffer>; headers?: Record<string, string> } = {}) {
  if (!r2) throw new ApiError(503, "STORAGE_UNAVAILABLE", "Photo storage is not set up.");
  const res = await r2.client.fetch(`${r2.bucket}/${key}`, { method, ...init, signal: AbortSignal.timeout(30_000) }).catch((err: unknown) => {
    console.error("R2 is not reachable", err);
  });
  if (res?.ok) return res;
  if (res) console.error(`R2 ${method} failed`, res.status, (await res.text()).match(/<Code>(.*?)<\/Code>/)?.[1]);
  throw new ApiError(503, "STORAGE_UNAVAILABLE", "Photo storage is not answering. Please try again.");
}

/** Saves a JPEG or PNG. Keep the returned key in the database. */
export async function saveImage(folder: "jobs", bytes: Uint8Array<ArrayBuffer>) {
  if (bytes.length > MAX_BYTES) throw new ApiError(413, "TOO_LARGE", "The photo must be 5 MB or smaller.");
  const type = imageType(bytes);
  if (!type) throw new ApiError(422, "NOT_AN_IMAGE", "Send a JPEG or PNG photo.");
  const key = `${folder}/${randomUUID()}.${type.ext}`;
  await send("PUT", key, { body: bytes, headers: { "Content-Type": type.mime, "Cache-Control": "public, max-age=31536000, immutable" } });
  return key;
}
export const readImage = async (key: string) => Buffer.from(await (await send("GET", key)).arrayBuffer());
export const deleteImage = (key: string) => send("DELETE", key);
export const imageUrl = (key: string) => `${r2 ? r2.publicUrl : ""}/${key}`;
