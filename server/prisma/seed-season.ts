/**
 * npm run db:seed:season - a finished season for demos: jobs, bills, payments, diesel, repairs and pay since the season began.
 * Run db:seed first. Fictional, repeatable, and only added once.
 */
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import { Prisma, type ResourceKind, type Service } from "../src/generated/prisma/client.js";
import { dayStart, today } from "../src/lib/input.js";
import { settings } from "../src/lib/settings.js";
import { NEEDS } from "../src/lib/machines.js";

if (env.NODE_ENV === "production") throw new Error("Demo records must not be created in production.");
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const NOTE = "Demo season";

// The same numbers every time, so a demo can be practised.
let state = 7;
const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
const between = (low: number, high: number) => low + random() * (high - low);
const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
const money = (n: number) => new Prisma.Decimal(n.toFixed(2));

const [year, month] = today().split("-").map(Number) as [number, number];
const start = dayStart(month >= 6 && month <= 10 ? `${year}-06-01` : `${month > 10 ? year : year - 1}-11-01`);
const days = Math.floor((dayStart(today()).getTime() - start.getTime()) / DAY); // up to yesterday

if (await db.job.findFirst({ where: { note: NOTE } })) console.log("The demo season is already there.");
else if (days < 7) console.log("The season began less than a week ago, so there is nothing to show yet.");
else {
  const [fields, resources, rates, prices, manager, owner] = await Promise.all([
    db.field.findMany({ include: { farmer: true }, orderBy: { id: "asc" } }),
    db.resource.findMany({ include: { equipment: true, operator: true }, orderBy: { id: "asc" } }),
    db.serviceRate.findMany(),
    settings(db),
    db.user.findUniqueOrThrow({ where: { email: "manager@dharti.example" } }),
    db.user.findUniqueOrThrow({ where: { email: "owner@dharti.example" } }),
  ]);
  const operators = await db.user.findMany({ where: { role: "OPERATOR", active: true, email: { endsWith: "@dharti.example" } }, include: { resource: true }, orderBy: { id: "asc" } });
  for (const o of operators) if (!o.resource) o.resource = await db.resource.create({ data: { kind: "OPERATOR", operatorId: o.id } });

  // One or two jobs for each operator on about one day in four. T-07 is left out, so the dashboard has an idle machine to point at.
  const plan: { day: number; hour: number; operator: number; service: Service; hours: number }[] = [];
  const mix: Service[] = ["SEED_DRILL", "SEED_DRILL", "ROTAVATOR", "ROTAVATOR", "HARVESTER", "STRAW_REAPER"];
  for (let day = 0; day < days; day++) {
    operators.forEach((_, operator) => {
      if (random() < 0.77) return;
      for (const hour of random() < 0.4 ? [6, 12] : [6]) plan.push({ day, hour, operator, service: pick(mix), hours: Math.round(between(2, 4.5) * 10) / 10 });
    });
  }

  // Machines are chosen per slot so nobody is booked twice, and meters are filled in order of time.
  const machines = (kind: ResourceKind) => resources.filter((r) => r.kind === kind && !["T-07", "T-08"].includes(r.equipment?.code ?? ""));
  const taken = new Set<string>();
  const work = plan.flatMap((p) => {
    const chosen = NEEDS[p.service].filter((k) => k !== "OPERATOR").map((kind) => {
      const free = machines(kind).filter((r) => !taken.has(`${p.day} ${p.hour} ${r.id}`));
      return free.length ? pick(free.slice(0, 4)) : null;
    });
    if (chosen.some((r) => !r)) return [];
    chosen.forEach((r) => taken.add(`${p.day} ${p.hour} ${r!.id}`));
    return [{ ...p, chosen: chosen as (typeof resources)[number][] }];
  });
  const total = new Map<number, number>();
  for (const w of work) total.set(w.chosen[0]!.equipmentId!, (total.get(w.chosen[0]!.equipmentId!) ?? 0) + w.hours);
  // Readings end where the machine stands today.
  const meter = new Map(resources.filter((r) => r.equipment?.meterHours).map((r) => [r.equipmentId!, Math.max(0, Number(r.equipment!.meterHours) - (total.get(r.equipmentId!) ?? 0))]));

  let bills = 0;
  await db.$transaction(async (tx) => {
    for (const w of work) {
      const operator = operators[w.operator]!;
      const field = pick(fields);
      const { basis, rate } = rates.find((r) => r.service === w.service)!;
      const startAt = new Date(start.getTime() + w.day * DAY + w.hour * HOUR);
      const endAt = new Date(startAt.getTime() + w.hours * HOUR);
      const machine = w.chosen[0]!.equipmentId!;
      const from = meter.get(machine)!;
      meter.set(machine, from + w.hours);
      const idle = random() < 0.15 ? 0.5 : 0;
      const booking = await tx.booking.create({
        data: {
          fieldId: field.id, service: w.service, basis, rate, status: "COMPLETED", crop: field.crop,
          requestedDate: new Date(startAt.getTime() - (startAt.getTime() % DAY)), receivedAt: new Date(startAt.getTime() - 2 * DAY), startAt, endAt,
          slots: { create: [...w.chosen.map((r) => r.id), operator.resource!.id].map((resourceId) => ({ resourceId, busyFrom: new Date(startAt.getTime() - HOUR / 2), busyUntil: new Date(endAt.getTime() + HOUR / 2), released: true })) },
        },
      });
      // A job is saved first and finished with its photo afterwards, the way the operator does it.
      const job = await tx.job.create({ data: { bookingId: booking.id, equipmentId: machine, meterStart: money(from), startedAt: startAt, startedById: operator.id, note: NOTE } });
      const photo = await tx.jobPhoto.create({ data: { jobId: job.id, filename: "field.jpg", contentType: "image/jpeg", storageKey: `demo/${job.id}.jpg`, uploadedAt: endAt, uploadedById: operator.id } });
      const last = work.length - work.indexOf(w) <= 3; // the newest ones still wait for a bill
      await tx.job.update({
        where: { id: job.id },
        data: {
          status: last ? "APPROVED" : "INVOICED", version: 4, meterEnd: money(from + w.hours), idleHours: idle, idleReason: idle ? "Wet soil" : null, approvedIdleHours: idle, actualAcres: field.areaAcres,
          photoId: photo.id, finishedAt: endAt, finishedById: operator.id, approvedAt: endAt, approvedById: operator.id, approvalBasis: "FARMER", farmerConfirmed: true,
        },
      });
      const normal = w.service === "HARVESTER" ? 12 : 6;
      const litres = Math.round(w.hours * normal * between(0.85, 1.1));
      await tx.fuelFill.create({ data: { equipmentId: machine, jobId: job.id, litres, cost: litres * 90, filledAt: startAt, filledById: operator.id } });
      if (w.service === "HARVESTER") await tx.followUp.create({ data: { harvestId: booking.id, status: random() < 0.6 ? "DECLINED" : "OPEN", createdAt: endAt } });
      if (last) continue;

      const quantity = basis === "HOUR" ? money(w.hours - idle) : field.areaAcres;
      const amount = quantity.times(rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      // Most pay at once or after a week, some only a part, and some wait for the mandi.
      const luck = random();
      const paid = luck < 0.65 ? amount : luck < 0.8 ? money(Math.round(Number(amount) / 200) * 100) : money(0);
      const invoice = await tx.invoice.create({ data: { farmerId: field.farmerId, total: amount, paid, createdAt: endAt, lines: { create: { jobId: job.id, service: w.service, basis, rate, quantity, amount } } } });
      bills++;
      if (paid.gt(0)) {
        const upi = random() < 0.4;
        const receivedAt = new Date(Math.min(endAt.getTime() + Math.floor(between(0, 8)) * DAY, dayStart(today()).getTime()));
        await tx.payment.create({ data: { invoiceId: invoice.id, amount: paid, method: upi ? "UPI" : "CASH", reference: upi ? `DEMO-S${invoice.id}` : null, receivedAt, receivedById: manager.id } });
      }
    }

    // Finished repairs, and pay for everything older than two weeks.
    const mechanic = await tx.user.findUniqueOrThrow({ where: { email: "mechanic@dharti.example" } });
    for (const [code, issue, cost, day] of [["T-03", "Clutch plate worn", 6800, 12], ["HV-01", "Drive belt changed", 5200, 25], ["SR-01", "Blade replaced", 3100, 34]] as const) {
      if (day >= days || (await tx.maintenanceTicket.findFirst({ where: { machine_code: code, status: { not: "fixed" } } }))) continue;
      const at = new Date(start.getTime() + day * DAY);
      const { meter_hours } = await tx.servicePlan.findUniqueOrThrow({ where: { machine_code: code } });
      await tx.maintenanceTicket.create({ data: { machine_code: code, kind: "breakdown", status: "fixed", issue, meter_hours, reported_at: at, assigned_to_id: mechanic.id, assigned_at: at, fixed_at: new Date(at.getTime() + DAY), work_done: issue, hours_spent: 3, parts_cost: cost, events: { create: { mechanic_id: mechanic.id, status: "fixed", created_at: at } } } });
    }
    const paidAt = new Date(dayStart(today()).getTime() - 14 * DAY);
    for (const operator of operators) {
      const jobs = await tx.job.findMany({ where: { note: NOTE, startedById: operator.id, finishedAt: { lt: paidAt } } });
      const hours = jobs.reduce((sum, j) => sum.plus(j.meterEnd!).minus(j.meterStart), new Prisma.Decimal(0));
      if (hours.isZero()) continue;
      const payout = await tx.payout.create({ data: { operatorId: operator.id, hours, wage: prices.operatorWage, amount: hours.times(prices.operatorWage), paidAt, paidById: owner.id } });
      await tx.job.updateMany({ where: { id: { in: jobs.map((j) => j.id) } }, data: { payoutId: payout.id } });
    }
  }, { timeout: 300_000, maxWait: 20_000 });
  console.log(`Demo season added: ${work.length} jobs and ${bills} bills over ${days} days`);
}
await db.$disconnect();
