import webpush from "web-push";
import { db } from "../db.js";
import { env } from "../env.js";
import type { Prisma } from "../generated/prisma/client.js";

/** Alerts on phones and computers while the website is closed. The browser makers deliver them for free. */
const keys = env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY } : null;
export const pushKey = keys?.publicKey ?? null;

/** Only the delivery services of the browsers, so nobody can point the server at another address. */
const HOSTS = ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];
export function isPushService(endpoint: string) {
  const url = URL.parse(endpoint);
  return url?.protocol === "https:" && !url.port && HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
}

/** Never fails the work it belongs to. An address that no longer exists is removed. */
export async function alert(to: Prisma.UserWhereInput, message: { title: string; body: string; url: string }) {
  if (!keys) return;
  const subject = env.CLIENT_ORIGIN.startsWith("https:") ? env.CLIENT_ORIGIN : "mailto:alerts@dharti.example";
  try {
    const rows = await db.pushSubscription.findMany({ where: { user: { ...to, active: true } } });
    await Promise.all(rows.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), { vapidDetails: { subject, ...keys }, TTL: 6 * 60 * 60, urgency: "high", timeout: 10_000 })
        .catch(async (err: { statusCode?: number }) => {
          if (err.statusCode === 404 || err.statusCode === 410) await db.pushSubscription.deleteMany({ where: { endpoint: s.endpoint } });
          else console.error("An alert was not delivered", err.statusCode ?? "");
        }),
    ));
  } catch (err) {
    console.error("Alerts failed", err);
  }
}
