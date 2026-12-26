import { existsSync } from "node:fs";
import { z } from "zod";

if (existsSync(".env")) process.loadEnvFile(".env");

const parsed = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().startsWith("postgres"),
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
export const env = parsed.data;
