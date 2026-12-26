import { existsSync } from "node:fs";
import { z } from "zod";

if (existsSync(".env")) process.loadEnvFile(".env");

const optional = z.string().trim().optional().transform((v) => v || undefined);
const parsed = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().startsWith("postgres"),
    OPENWEATHER_API_KEY: optional,
    GEMINI_API_KEY: optional,
    GEMINI_MODEL: optional,
    // Cloudflare R2 photo storage. Uploads stay off until all five are set.
    R2_ACCOUNT_ID: optional,
    R2_BUCKET: optional,
    R2_ACCESS_KEY_ID: optional,
    R2_SECRET_ACCESS_KEY: optional,
    R2_PUBLIC_URL: optional,
    // Missed calls from a phone provider. Off until both are set.
    TELEPHONY_SECRET: optional.pipe(z.string().min(16).optional()),
    TELEPHONY_NUMBER: optional.pipe(z.string().regex(/^[6-9]\d{9}$/).optional()),
    // SMS or WhatsApp service that sends the waiting messages. Off until both are set.
    MESSAGE_URL: optional.pipe(z.url({ protocol: /^https?$/ }).optional()),
    MESSAGE_SECRET: optional.pipe(z.string().min(16).optional()),
    // Alerts for mechanics while the website is closed. Make them with: npm run push:keys
    VAPID_PUBLIC_KEY: optional,
    VAPID_PRIVATE_KEY: optional,
    // Farmers pay bills online without real money. On unless this is production.
    TEST_PAYMENTS: optional.pipe(z.enum(["on", "off"]).optional()),
    // Razorpay's own test page. Without both keys our test page is shown. Live keys are refused.
    RAZORPAY_KEY_ID: optional.pipe(z.string().startsWith("rzp_test_").optional()),
    RAZORPAY_KEY_SECRET: optional,
    REDIS_URL: z.string().regex(/^rediss?:\/\//),
    PORT: z.coerce.number().int().default(4000),
    CLIENT_ORIGIN: z.url().default("http://localhost:5173"),
    // Number of reverse proxies in front of the server. Needed for correct client IPs when hosted.
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  })
  .safeParse(process.env);

if (!parsed.success) {
  // Names only: values may be secret.
  throw new Error(`Check server/.env: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
}
const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_URL, TEST_PAYMENTS, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, ...rest } = parsed.data;
const r2Values = { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_URL };
const missing = Object.entries(r2Values).filter(([, value]) => !value).map(([name]) => name);
if (missing.length && missing.length < 5) console.warn(`Photo upload is off. Missing in server/.env: ${missing.join(", ")}`);

export const env = {
  ...rest,
  TEST_PAYMENTS: TEST_PAYMENTS ? TEST_PAYMENTS === "on" : rest.NODE_ENV !== "production",
  RAZORPAY: RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET ? { keyId: RAZORPAY_KEY_ID, keySecret: RAZORPAY_KEY_SECRET } : null,
  R2: R2_ACCOUNT_ID && R2_BUCKET && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_PUBLIC_URL
    ? {
        accountId: R2_ACCOUNT_ID,
        bucket: R2_BUCKET,
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
        publicUrl: R2_PUBLIC_URL.replace(/\/+$/, ""),
      }
    : null,
};
