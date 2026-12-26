/** Demo accounts, districts, farmers and fields. Safe to run again because existing records are left alone. */
import { readFileSync } from "node:fs";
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

// Villages and fields come from the wireframe data. Names are replaced with demo names.
// Bigha sizes come from the researched table, not from the wireframe samples.
const sample = JSON.parse(readFileSync(new URL("../../docs/wireframes/seed-data.json", import.meta.url), "utf8")) as {
  districts: { name: string }[];
  farmers: { id: number; phone: string; village: string; district: string }[];
  fields: { farmer_id: number; crop: string; input_area: number; unit: "bigha" | "acre" }[];
};
const malwa = await db.bighaSize.findUniqueOrThrow({ where: { code: "mp-malwa" } });
await db.district.createMany({
  data: sample.districts.map((d) => ({ state: malwa.state, name: d.name, acresPerBigha: malwa.acresPerBigha, bighaSizeId: malwa.id })),
  skipDuplicates: true,
});
const districts = new Map((await db.district.findMany({ where: { state: malwa.state } })).map((d) => [d.name, d]));
const demoAccount = await db.user.findUnique({ where: { email: "farmer@dharti.example" }, include: { farmer: true } });
let added = 0;
for (const f of sample.farmers) {
  const phone = f.phone.replace(/\D/g, "");
  const district = districts.get(f.district)!;
  if (await db.farmer.findUnique({ where: { phone } })) continue;
  await db.farmer.create({
    data: {
      name: f.id === 1 ? "Demo Farmer" : `Demo Farmer ${f.id}`,
      phone,
      village: f.village,
      districtId: district.id,
      userId: f.id === 1 && demoAccount && !demoAccount.farmer ? demoAccount.id : null,
      fields: {
        create: sample.fields.filter((x) => x.farmer_id === f.id).map((x) => ({
          crop: x.crop,
          inputArea: x.input_area,
          unit: x.unit === "acre" ? ("ACRE" as const) : ("BIGHA" as const),
          acresPerUnit: x.unit === "acre" ? 1 : district.acresPerBigha,
          areaAcres: x.unit === "acre" ? x.input_area : district.acresPerBigha.mul(x.input_area).toDecimalPlaces(2),
        })),
      },
    },
  });
  added++;
}
console.log(`Demo farmers added: ${added} of ${sample.farmers.length}`);
await db.$disconnect();
