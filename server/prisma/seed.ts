/** Demo accounts and work for the demo operator. Safe to run again because existing records are left alone. */
import { z } from "zod";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import { dayStart, toDate, today } from "../src/lib/input.js";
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

// Fictional records from docs/wireframes/seed-data.json, dated today and tomorrow so the operator has work to open.
const added = await db.$transaction(async (tx) => {
  if (await tx.booking.count()) return 0;
  const operator = await tx.user.findUniqueOrThrow({ where: { email: "operator@dharti.example" } });
  const operatorResource = await tx.resource.upsert({
    where: { operatorId: operator.id }, update: {}, create: { kind: "OPERATOR", operatorId: operator.id },
  });
  const machine = async (code: string, kind: "TRACTOR" | "SEED_DRILL", meterHours?: string) => {
    const { id } = await tx.equipment.upsert({ where: { code }, update: {}, create: { code, meterHours } });
    return tx.resource.upsert({ where: { equipmentId: id }, update: {}, create: { kind, equipmentId: id } });
  };
  const resources = [operatorResource, await machine("T-08", "TRACTOR", "3105.0"), await machine("SD-4", "SEED_DRILL")];
  const tomorrow = toDate(today());
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const work = [
    { name: "Ramesh Patel", phone: "9000000101", village: "Sanwer", bigha: "4.8", acres: "3.00", date: today(), hours: 3 },
    { name: "Rajesh Dangi", phone: "9000000106", village: "Gautampura", bigha: "9.6", acres: "6.00", date: tomorrow.toISOString().slice(0, 10), hours: 4 },
  ];
  for (const { name, phone, village, bigha, acres, date, hours } of work) {
    const farmer = await tx.farmer.upsert({ where: { phone }, update: {}, create: { name, phone, village, district: "Indore" } });
    const field = await tx.field.create({
      data: { farmerId: farmer.id, crop: "Soybean", inputArea: bigha, unit: "BIGHA", acresPerUnit: "0.625", areaAcres: acres },
    });
    const at = (hour: number) => new Date(dayStart(date).getTime() + hour * 60 * 60 * 1000);
    await tx.booking.create({
      data: {
        fieldId: field.id, service: "SEED_DRILL", basis: "ACRE", rate: "900", status: "SCHEDULED",
        requestedDate: toDate(date), receivedAt: new Date(), startAt: at(6), endAt: at(6 + hours),
        slots: { create: resources.map((r) => ({ resourceId: r.id, busyFrom: at(5.5), busyUntil: at(6.5 + hours) })) },
      },
    });
  }
  return work.length;
}, { timeout: 30_000 });
console.log(`Demo bookings added: ${added}`);
await db.$disconnect();
