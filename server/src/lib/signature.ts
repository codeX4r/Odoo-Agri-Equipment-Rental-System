import { createHmac, timingSafeEqual } from "node:crypto";

/** The same signature protects calls that come in from a phone provider and messages that go out to one. */
export const sign = (secret: string, timestamp: string, body: string | Buffer) => createHmac("sha256", secret).update(`${timestamp}.`).update(body).digest("hex");

const FRESH_SECONDS = 5 * 60;
/** Right secret, and sent just now, so a copied call cannot be used later. */
export function isSigned(secret: string, timestamp: string, body: Buffer, signature: string) {
  if (!/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > FRESH_SECONDS) return false;
  const [mine, theirs] = [Buffer.from(sign(secret, timestamp, body)), Buffer.from(signature)];
  return mine.length === theirs.length && timingSafeEqual(mine, theirs);
}
