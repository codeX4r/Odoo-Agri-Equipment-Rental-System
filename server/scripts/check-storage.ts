/** npm run storage:check - uploads a tiny photo to R2, opens its public address, then deletes it. */
import { deleteImage, imageUrl, saveImage } from "../src/lib/storage.js";

const png = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
const key = await saveImage("jobs", png);
console.log("Upload: OK");
try {
  const res = await fetch(imageUrl(key), { signal: AbortSignal.timeout(20_000) });
  const same = res.ok && Buffer.from(await res.arrayBuffer()).equals(Buffer.from(png));
  console.log(`Public address: ${same ? "OK" : `FAILED (${res.status}). Check R2_PUBLIC_URL belongs to R2_BUCKET.`}`);
  if (!same) process.exitCode = 1;
} finally {
  await deleteImage(key);
  console.log("Delete: OK");
}
