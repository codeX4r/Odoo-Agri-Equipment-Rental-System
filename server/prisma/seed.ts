/** Demo accounts, districts, farmers, fields, operator work and workshop. Safe to run again because existing records are left alone. */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { db } from "../src/db.js";
import type { ResourceKind } from "../src/generated/prisma/client.js";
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
  ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ name: `Demo Operator ${n}`, email: `operator${n}@dharti.example`, role: "OPERATOR" as const })), // ten, as in the brief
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
  loans: { machine: string; bank: string; emi: number; left: number }[];
  subsidy: { machine: string; price: number; percent: number };
  tools: { battery_sprayers: string[]; water_pumps: string[] };
  seed_drills: { code: string }[];
  machines: { code: string; kind: string; meter: number; next_service: number }[];
  parts: { name: string; fits: string; stock: number; minimum: number; cost: number }[];
  fields: { farmer_id: number; crop: string; input_area: number; unit: "bigha" | "acre" }[];
};
const malwa = await db.bighaSize.findUniqueOrThrow({ where: { code: "mp-malwa" } });
await db.district.createMany({
  data: sample.districts.map((d) => ({ state: malwa.state, name: d.name, acresPerBigha: malwa.acresPerBigha, bighaSizeId: malwa.id })),
  skipDuplicates: true,
});
await db.district.updateMany({
  where: { state: malwa.state, name: { in: sample.districts.map((d) => d.name) }, acresPerBigha: null },
  data: { acresPerBigha: malwa.acresPerBigha, bighaSizeId: malwa.id },
});
const districts = new Map((await db.district.findMany({ where: { state: malwa.state } })).map((d) => [d.name, { id: d.id, acresPerBigha: d.acresPerBigha ?? malwa.acresPerBigha }]));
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

// Every machine can be booked. T-08 starts at 3105 so the demo readings in the documents work.
const meterOf = (m: { code: string; meter: number }) => (m.code === "T-08" ? 3105 : m.meter);
const fleet = [
  ...sample.machines.map((m) => ({ code: m.code, meterHours: meterOf(m), kind: m.kind.toUpperCase().replace(" ", "_") as ResourceKind })),
  ...sample.seed_drills.map(({ code }) => ({ code, meterHours: null, kind: "SEED_DRILL" as const })),
];
let machinesAdded = 0;
for (const { code, meterHours, kind } of fleet) {
  if (await db.equipment.findUnique({ where: { code } })) continue;
  await db.equipment.create({ data: { code, meterHours, resource: { create: { kind } } } });
  machinesAdded++;
}
// The loans and the subsidy claim of the new harvester, dated around today.
const onMachine = async (code: string) => (await db.equipment.findUniqueOrThrow({ where: { code } })).id;
if (!(await db.loan.count())) {
  const later = (days: number) => toDate(fromDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000)));
  for (const [i, loan] of sample.loans.entries()) {
    const nextDue = later(5 + i * 5);
    await db.loan.create({ data: { equipmentId: await onMachine(loan.machine), bank: loan.bank, emi: loan.emi, left: loan.left, nextDue, dueDay: nextDue.getUTCDate() } });
  }
  const { id: userId } = await db.user.findUniqueOrThrow({ where: { email: "owner@dharti.example" } });
  const { machine, price, percent } = sample.subsidy;
  await db.subsidy.create({
    data: {
      equipmentId: await onMachine(machine), price, percent, stage: "INSPECTED",
      steps: { create: (["APPLIED", "PAPERS_CHECKED", "INSPECTED"] as const).map((stage, i) => ({ stage, doneOn: later(-90 + i * 30), userId })) },
    },
  });
  console.log("Demo loans and subsidy added");
}
console.log(`Demo machines added: ${machinesAdded} of ${fleet.length}`);

const { count: toolsAdded } = await db.tool.createMany({
  data: [
    ...sample.tools.battery_sprayers.map((code) => ({ code, kind: "BATTERY_SPRAYER" as const })),
    ...sample.tools.water_pumps.map((code) => ({ code, kind: "WATER_PUMP" as const })),
  ],
  skipDuplicates: true,
});
console.log(`Demo tools added: ${toolsAdded}`);

// Two seed drill bookings on the farmers' first fields, dated today and tomorrow so the operator has work to open.
const bookings = await db.$transaction(async (tx) => {
  if (await tx.booking.count()) return 0;
  const operator = await tx.user.findUniqueOrThrow({ where: { email: "operator@dharti.example" } });
  const operatorResource = await tx.resource.upsert({
    where: { operatorId: operator.id }, update: {}, create: { kind: "OPERATOR", operatorId: operator.id },
  });
  const machine = (code: string) => tx.resource.findFirstOrThrow({ where: { equipment: { code } } });
  const resources = [operatorResource, await machine("T-08"), await machine("SD-4")];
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
  // Three requests nobody has answered yet, and two bookings waiting for a machine.
  const ago = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
  await tx.request.createMany({
    data: [
      { channel: "MISSED_CALL", phone: "9000000104", receivedAt: ago(5) },
      { channel: "WHATSAPP", phone: "9000000105", name: "Demo Farmer 5", village: "Hatod", machine: "seed_drill", wantedDate: tomorrow, note: "Voice note: wants the drill before the next rain", receivedAt: ago(3) },
      { channel: "CALL", phone: "9000000103", name: "Demo Farmer 3", village: "Palia", machine: "seed_drill", isGroup: true, note: "Sarpanch, machines for 20 families", receivedAt: ago(1) },
    ],
  });
  for (const [phone, service, hours] of [["9000000102", "SEED_DRILL", 26], ["9000000108", "ROTAVATOR", 24]] as const) {
    const field = await tx.field.findFirstOrThrow({ where: { farmer: { phone } }, orderBy: { id: "asc" } });
    const { basis, rate } = await tx.serviceRate.findUniqueOrThrow({ where: { service } });
    await tx.booking.create({ data: { fieldId: field.id, service, basis, rate, requestedDate: tomorrow, receivedAt: ago(hours) } });
  }
  return work.length + 2;
}, { timeout: 30_000 });
console.log(`Demo bookings added: ${bookings}`);

// Service plans, spare parts and two open repairs for the demo mechanic, only when the workshop is empty.
const workshop = await db.$transaction(async (tx) => {
  if ((await tx.servicePlan.count()) || (await tx.sparePart.count())) return false;
  const mechanic = await tx.user.findUniqueOrThrow({ where: { email: "mechanic@dharti.example" } });
  const type = (kind: string) => kind[0]!.toUpperCase() + kind.slice(1);
  await tx.servicePlan.createMany({
    data: sample.machines.map((m) => ({
      machine_code: m.code, machine_type: type(m.kind), meter_hours: meterOf(m), next_service_hours: m.next_service,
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
      machine_code: "T-05", kind: "breakdown", status: "reported", issue: "Hydraulic hose burst", location: "Hatod", meter_hours: meter("T-05"), assigned_to_id: mechanic.id, assigned_at: new Date(),
      events: { create: { mechanic_id: mechanic.id, status: "reported" } },
    },
  });
  await tx.maintenanceTicket.create({
    data: {
      machine_code: "HV-02", kind: "service", status: "waiting_for_part", issue: "Service overdue, belt worn", meter_hours: meter("HV-02"), assigned_to_id: mechanic.id, assigned_at: new Date(),
      events: { create: [{ mechanic_id: mechanic.id, status: "in_repair" }, { mechanic_id: mechanic.id, status: "waiting_for_part", needed_part_id: belt.id }] },
    },
  });
  return true;
}, { timeout: 30_000 });
console.log(workshop ? "Demo workshop added" : "Workshop already has records");
await db.$disconnect();
