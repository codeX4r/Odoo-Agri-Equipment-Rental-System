/**
 * npm run db:seed:sample - 144 connected demo rows: farmers, fields, requests, queue, finished jobs, bills, payments, diesel, tools and old dues.
 * Run db:seed first. Fictional, only added once, and never touches the records of anyone else.
 */
import { readFileSync } from "node:fs";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import { Prisma, type Service } from "../src/generated/prisma/client.js";
import { dayStart, today, toDate, fromDate } from "../src/lib/input.js";
import { settings } from "../src/lib/settings.js";
import { saveImage } from "../src/lib/storage.js";

if (env.NODE_ENV === "production") throw new Error("Demo records must not be created in production.");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const FIRST = 9000000201; // demo numbers, after those of db:seed
const FARMERS = 20;
const phones = Array.from({ length: FARMERS }, (_, i) => String(FIRST + i));
const places = [
  ["Indore", "Sanwer"], ["Indore", "Depalpur"], ["Indore", "Betma"], ["Indore", "Hatod"], ["Indore", "Gautampura"], ["Indore", "Kampel"], ["Indore", "Manglia"], ["Indore", "Simrol"],
  ["Dewas", "Tonk Khurd"], ["Dewas", "Sonkatch"], ["Dewas", "Bagli"], ["Dewas", "Hatpipliya"], ["Ujjain", "Tarana"], ["Ujjain", "Badnagar"], ["Ujjain", "Mahidpur"], ["Ujjain", "Ghatiya"],
] as const;
const crops = ["Wheat", "Gram", "Mustard", "Wheat", "Soybean"];
const areas = [3.2, 4.8, 6.4, 8, 5.6, 9.6, 2.4, 7.2]; // bigha
const onDay = (ahead: number) => toDate(fromDate(new Date(toDate(today()).getTime() + ahead * DAY)));
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

/** Finished work: days ago, machine, drill, operator, hours, hours lost, and the share of the bill that is paid. */
const done: { ago: number; service: Service; machines: string[]; operator: number; hours: number; idle: number; paid: number; method: "CASH" | "UPI" }[] = [
  { ago: 24, service: "SEED_DRILL", machines: ["T-02", "SD-1"], operator: 5, hours: 3.5, idle: 0, paid: 1, method: "CASH" },
  { ago: 21, service: "ROTAVATOR", machines: ["T-03"], operator: 6, hours: 4, idle: 0.5, paid: 1, method: "UPI" },
  { ago: 17, service: "SEED_DRILL", machines: ["T-04", "SD-2"], operator: 7, hours: 3, idle: 0, paid: 0.5, method: "CASH" },
  { ago: 13, service: "STRAW_REAPER", machines: ["SR-01"], operator: 8, hours: 2.5, idle: 0, paid: 1, method: "UPI" },
  { ago: 9, service: "SEED_DRILL", machines: ["T-02", "SD-3"], operator: 9, hours: 4, idle: 0, paid: 0, method: "CASH" },
  { ago: 6, service: "ROTAVATOR", machines: ["T-07"], operator: 10, hours: 3, idle: 0, paid: 0.5, method: "UPI" },
  { ago: 4, service: "STRAW_REAPER", machines: ["SR-02"], operator: 5, hours: 3, idle: 0, paid: 1, method: "CASH" },
  { ago: 2, service: "SEED_DRILL", machines: ["T-03", "SD-5"], operator: 6, hours: 3.5, idle: 0, paid: 1, method: "CASH" },
];

if (await db.farmer.findFirst({ where: { phone: { in: phones } } })) console.log("The sample data is already there.");
else {
  const photo = new Uint8Array(readFileSync(new URL("./sample-field.jpg", import.meta.url)));
  // Saved before the transaction, so a slow upload holds no locks. Without storage the jobs simply have no picture to open.
  const keys = await Promise.all(done.map((_, i) => (env.R2 ? saveImage("jobs", photo) : `demo/sample-${i + 1}.jpg`)));

  const rows = await db.$transaction(async (tx) => {
    const count: Record<string, number> = {};
    const add = (table: string, n = 1) => (count[table] = (count[table] ?? 0) + n);
    const [districts, rates, prices, manager, operators, machines, tools] = await Promise.all([
      tx.district.findMany({ where: { state: "Madhya Pradesh", name: { in: ["Indore", "Dewas", "Ujjain"] } } }),
      tx.serviceRate.findMany(),
      settings(tx),
      tx.user.findUniqueOrThrow({ where: { email: "manager@dharti.example" } }),
      tx.user.findMany({ where: { role: "OPERATOR", email: { endsWith: "@dharti.example" } }, include: { resource: true } }),
      tx.equipment.findMany({ include: { resource: true } }),
      tx.tool.findMany({ where: { inRepair: false, loans: { none: { returnedAt: null } } }, orderBy: { id: "asc" } }),
    ]);

    add("farmers", (await tx.farmer.createMany({
      data: phones.map((phone, i) => {
        const [district, village] = places[i % places.length]!;
        return { name: `Demo Farmer ${i + 13}`, phone, village, districtId: districts.find((d) => d.name === district)!.id };
      }),
    })).count);
    const farmers = await tx.farmer.findMany({ where: { phone: { in: phones } }, orderBy: { phone: "asc" } });
    add("fields", (await tx.field.createMany({
      data: farmers.map((f, i) => {
        const acresPerUnit = districts.find((d) => d.id === f.districtId)!.acresPerBigha!;
        const inputArea = new Prisma.Decimal(areas[i % areas.length]!);
        return { farmerId: f.id, name: i % 3 ? null : "Near the well", crop: crops[i % crops.length]!, inputArea, unit: "BIGHA" as const, acresPerUnit, areaAcres: inputArea.times(acresPerUnit).toDecimalPlaces(2) };
      }),
    })).count);
    const fields = await tx.field.findMany({ where: { farmerId: { in: farmers.map((f) => f.id) } }, orderBy: { farmerId: "asc" } });
    const rateOf = (service: Service) => rates.find((r) => r.service === service)!;

    // Requests nobody has answered yet. Some come from numbers we do not know.
    add("requests", (await tx.request.createMany({
      data: Array.from({ length: 10 }, (_, i) => {
        const known = i % 2 ? farmers[i]! : null;
        const channel = (["MISSED_CALL", "CALL", "WHATSAPP"] as const)[i % 3]!;
        return {
          channel, phone: known?.phone ?? String(FIRST + 50 + i), receivedAt: ago(2 + i * 3), status: i % 5 === 4 ? ("CALLBACK" as const) : ("NEW" as const),
          ...(channel !== "MISSED_CALL" && { name: known?.name ?? `Demo Caller ${i + 1}`, village: known?.village ?? "Sanwer", machine: ["seed_drill", "rotavator", "tractor"][i % 3]!, wantedDate: onDay(2 + (i % 4)) }),
        };
      }),
    })).count);

    // The queue: work without a time yet.
    add("bookings", (await tx.booking.createMany({
      data: fields.slice(8, 16).map((field, i) => {
        const { service, basis, rate } = rateOf((["SEED_DRILL", "ROTAVATOR", "SEED_DRILL", "TRACTOR"] as const)[i % 4]!);
        return { fieldId: field.id, crop: field.crop, service, basis, rate, requestedDate: onDay(1 + (i % 4)), receivedAt: ago(20 + i * 5) };
      }),
    })).count);

    // Readings end where each machine stands today, so the next job starts from the right number.
    const left = new Map<string, number>();
    for (const d of done) left.set(d.machines[0]!, (left.get(d.machines[0]!) ?? 0) + d.hours);
    for (const [i, d] of done.entries()) {
      const field = fields[i]!;
      const operator = operators.find((o) => o.email === `operator${d.operator}@dharti.example`)!;
      const used = d.machines.map((code) => machines.find((m) => m.code === code)!);
      const driver = operator.resource ?? (await tx.resource.upsert({ where: { operatorId: operator.id }, update: {}, create: { kind: "OPERATOR", operatorId: operator.id } }));
      const { basis, rate } = rateOf(d.service);
      const startAt = new Date(dayStart(fromDate(onDay(-d.ago))).getTime() + 7 * HOUR);
      const endAt = new Date(startAt.getTime() + d.hours * HOUR);
      const resourceIds = [...used.map((m) => m.resource!.id), driver.id];
      const booking = await tx.booking.create({
        data: {
          fieldId: field.id, crop: field.crop, service: d.service, basis, rate, status: "COMPLETED", requestedDate: onDay(-d.ago), receivedAt: new Date(startAt.getTime() - 2 * DAY), startAt, endAt, travelMinutes: 30,
          slots: { create: resourceIds.map((resourceId) => ({ resourceId, busyFrom: new Date(startAt.getTime() - HOUR / 2), busyUntil: new Date(endAt.getTime() + HOUR / 2), released: true })) },
        },
      });
      add("bookings"); add("slots", resourceIds.length);
      const machine = used[0]!;
      const meterStart = machine.meterHours!.minus(left.get(machine.code)!);
      left.set(machine.code, left.get(machine.code)! - d.hours);
      const job = await tx.job.create({ data: { bookingId: booking.id, equipmentId: machine.id, meterStart, startedAt: startAt, startedById: operator.id } });
      const picture = await tx.jobPhoto.create({ data: { jobId: job.id, filename: "field.jpg", contentType: "image/jpeg", storageKey: keys[i]!, uploadedAt: endAt, uploadedById: operator.id } });
      await tx.job.update({
        where: { id: job.id },
        data: {
          status: "INVOICED", version: 4, meterEnd: meterStart.plus(d.hours), idleHours: d.idle, idleReason: d.idle ? "Wet soil" : null, approvedIdleHours: d.idle, actualAcres: field.areaAcres, photoId: picture.id,
          finishedAt: endAt, finishedById: operator.id, approvedAt: endAt, approvedById: operator.id, approvalBasis: "NO_ACCOUNT", // these farmers have no login
        },
      });
      const litres = Math.round(d.hours * 6);
      await tx.fuelFill.create({ data: { equipmentId: machine.id, jobId: job.id, litres, cost: litres * 90, filledAt: startAt, filledById: operator.id } });
      add("jobs"); add("job_photos"); add("fuel_fills");

      const quantity = basis === "HOUR" ? new Prisma.Decimal(d.hours - d.idle) : field.areaAcres;
      const total = quantity.times(rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const paid = total.times(d.paid).toDecimalPlaces(d.paid === 1 ? 2 : 0);
      const invoice = await tx.invoice.create({ data: { farmerId: field.farmerId, total, paid, createdAt: endAt, lines: { create: { jobId: job.id, service: d.service, basis, rate, quantity, amount: total } } } });
      add("invoices"); add("invoice_lines");
      if (paid.gt(0)) {
        await tx.payment.create({ data: { invoiceId: invoice.id, amount: paid, method: d.method, reference: d.method === "UPI" ? `DEMO-SAMPLE-${i + 1}` : null, receivedAt: new Date(endAt.getTime() + HOUR), receivedById: manager.id } });
        add("payments");
      }
    }

    // Tools at farmers' homes: one is late, one is due today, the others are in time.
    const loans = ([[-5, -2], [-2, 0], [-1, 2], [0, 3]] as const).slice(0, tools.length).map(([out, due], i) => ({
      toolId: tools[i]!.id, farmerId: farmers[16 + i]!.id, outOn: onDay(out), dueOn: onDay(due), conditionOut: "Good, works", dayRate: prices.toolDayRate, lateRate: prices.toolLateRate, deposit: prices.toolDeposit, givenById: manager.id,
    }));
    add("tool_loans", (await tx.toolLoan.createMany({ data: loans })).count);

    // Balances from the paper khata.
    add("invoices", (await tx.invoice.createMany({
      data: farmers.slice(10, 17).map((f, i) => ({ farmerId: f.id, total: 800 + i * 450, oldDue: true, note: "From the old khata", createdAt: new Date(dayStart(fromDate(onDay(-60 - i * 9))).getTime()) })),
    })).count);
    return count;
  }, { timeout: 120_000, maxWait: 20_000 });
  console.log("Sample rows added:", rows, "total", Object.values(rows).reduce((a, b) => a + b, 0));
}
await db.$disconnect();
