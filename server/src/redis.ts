import { createClient } from "redis";
import { env } from "./env.js";

/** Holds only the sign-in and registration attempt counters. RESP 2 also works with old Redis versions. */
export const redis = createClient({ url: env.REDIS_URL, RESP: 2, pingInterval: 4 * 60 * 1000 }); // the ping keeps a hosted connection from going idle

let reported = false; // the client retries by itself, so log each outage once
redis.on("error", (err) => {
  if (!reported) console.error("Redis is not reachable. Sign-in and registration are paused.", err.code ?? err.message);
  reported = true;
});
redis.on("ready", () => {
  reported = false;
});
// Not awaited: it keeps retrying, so the server also starts while Redis is down.
void redis.connect();
