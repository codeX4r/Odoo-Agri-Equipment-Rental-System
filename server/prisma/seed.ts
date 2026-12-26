/** Demo accounts, districts, farmers, fields, operator work and workshop. Safe to run again because existing records are left alone. */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import { dayStart, fromDate, toDate, today } from "../src/lib/input.js";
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
  machines: { code: string; kind: string; meter: number; next_service: number }[];
  parts: { name: string; fits: string; stock: number; minimum: number; cost: number }[];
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

// Two seed drill bookings on the farmers' first fields, dated today and tomorrow so the operator has work to open.
const bookings = await db.$transaction(async (tx) => {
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
    { phone: "9000000101", date: today(), hours: 3 },
    { phone: "9000000106", date: fromDate(tomorrow), hours: 4 },
  ];
  for (const { phone, date, hours } of work) {
    const field = await tx.field.findFirstOrThrow({ where: { farmer: { phone } }, orderBy: { id: "asc" } });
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
console.log(`Demo bookings added: ${bookings}`);

// Service plans, spare parts and two open repairs for the demo mechanic, only when the workshop is empty.
const workshop = await db.$transaction(async (tx) => {
  if ((await tx.servicePlan.count()) || (await tx.sparePart.count())) return false;
  const mechanic = await tx.user.findUniqueOrThrow({ where: { email: "mechanic@dharti.example" } });
  const type = (kind: string) => kind[0]!.toUpperCase() + kind.slice(1);
  await tx.servicePlan.createMany({
    data: sample.machines.map((m) => ({
      machine_code: m.code, machine_type: type(m.kind), meter_hours: m.meter, next_service_hours: m.next_service,
      before_season: m.kind === "tractor" ? "Sowing, June" : "Wheat, March",
    })),
  });
  await tx.sparePart.createMany({
    data: sample.parts.map((p) => ({ name: p.name, fits: p.fits, stock: p.stock, minimum: p.minimum, unit_price: p.cost })),
  });
  const belt = await tx.sparePart.findFirstOrThrow({ where: { name: "Harvester drive belt" } });
  const meter = (code: string) => sample.machines.find((m) => m.code === code)!.meter;
  await tx.maintenanceTicket.create({
    data: {
      machine_code: "T-05", kind: "breakdown", status: "reported", issue: "Hydraulic hose burst", location: "Hatod", meter_hours: meter("T-05"),
      events: { create: { mechanic_id: mechanic.id, status: "reported" } },
    },
  });
  await tx.maintenanceTicket.create({
    data: {
      machine_code: "HV-02", kind: "service", status: "waiting_for_part", issue: "Service overdue, belt worn", meter_hours: meter("HV-02"),
      events: { create: [{ mechanic_id: mechanic.id, status: "in_repair" }, { mechanic_id: mechanic.id, status: "waiting_for_part", needed_part_id: belt.id }] },
    },
  });
  return true;
}, { timeout: 30_000 });
console.log(workshop ? "Demo workshop added" : "Workshop already has records");
await db.$disconnect();
