/** Demo accounts. Safe to run again because existing accounts are left alone. */
import { z } from "zod";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import { hashPassword } from "../src/lib/password.js";

if (env.NODE_ENV === "production") throw new Error("Demo accounts must not be created in production.");
// Only demo seeding accepts a short password. The API still requires 10–128 characters for new passwords.
const password = z.string().min(5).max(128).safeParse(process.env.SEED_PASSWORD);
if (!password.success) throw new Error("Set SEED_PASSWORD in server/.env (5 to 128 characters).");

const demo = [
  { name: "Demo Owner", email: "owner@dharti.example", role: "OWNER" },
  { name: "Demo Manager", email: "manager@dharti.example", role: "MANAGER" },
  { name: "Demo Operator", email: "operator@dharti.example", role: "OPERATOR" },
  { name: "Demo Mechanic", email: "mechanic@dharti.example", role: "MECHANIC" },
  { name: "Demo Farmer", email: "farmer@dharti.example", role: "FARMER" },
] as const;

const accounts = await Promise.all(demo.map(async (user) => ({
  ...user,
  passwordHash: await hashPassword(password.data),
  mustChangePassword: false,
})));
const { count } = await db.user.createMany({
  data: accounts,
  skipDuplicates: true,
});
console.log(`Demo accounts added: ${count} of ${demo.length}`);
await db.$disconnect();
