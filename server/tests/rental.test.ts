import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "../src/db.js";
import { Client, signedIn, startServer } from "./helpers.js";

// First, because the shared cleanup cannot delete fields that have bookings.
beforeEach(() => db.$executeRaw`TRUNCATE users, farmers, districts, equipment, requests, booking_groups, invoices, service_plans, tools, villages RESTART IDENTITY CASCADE`);
startServer();

const API = "/api/v1";
const DAY = 24 * 60 * 60 * 1000;
/** A date some days from now, in India. */
const day = (ahead: number) => new Date(Date.now() + ahead * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const at = (ahead: number, time: string) => `${day(ahead)}T${time}:00+05:30`;
const post = (c: Client, path: string, body: unknown = {}, headers = {}) => c.call("POST", API + path, body, { "Idempotency-Key": randomUUID(), ...headers });
const get = async (c: Client, path: string) => (await c.call("GET", API + path)).body;

let phones = 9000000000;
async function setup() {
  const owner = await signedIn("OWNER", "owner@x.example");
  const manager = await signedIn("MANAGER", "manager@x.example");
  const operator = await signedIn("OPERATOR", "operator@x.example");
  const district = await db.district.create({ data: { state: "Madhya Pradesh", name: "Indore", acresPerBigha: 0.625 } });
  for (const [code, kind] of [["T-01", "tractor"], ["T-02", "tractor"], ["SD-1", "seed_drill"], ["SD-2", "seed_drill"]]) {
    const engine = kind === "tractor" ? { meter_hours: "100", next_service_hours: "250" } : {};
    expect((await post(owner, "/equipment", { code, kind, ...engine })).status).toBe(201);
  }
  const farmer = async (name: string, village = "Sanwer") => {
    const f = (await post(manager, "/farmers", { name, phone: String(++phones), village, district_id: district.id })).body;
    const field = (await post(manager, `/farmers/${f.id}/fields`, { crop: "Soybean", input_area: "4.8", unit: "bigha" })).body;
    return { ...f, field_id: field.id as number };
  };
  const book = async (field_id: number, extra = {}) => {
    const made = await post(manager, "/bookings", { field_id, service: "seed_drill", requested_date: day(1), ...extra });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    return made.body;
  };
  /** Picks the free resources by name. */
  const slot = async (bookingId: number, names: string[], ahead = 1, from = "06:00", until = "09:00") => {
    const options = await get(manager, `/bookings/${bookingId}/options?start_at=${encodeURIComponent(at(ahead, from))}&end_at=${encodeURIComponent(at(ahead, until))}`);
    const resource_ids = names.map((n) => options.resources.find((r: { name: string }) => r.name === n).id as number);
    return { start_at: at(ahead, from), end_at: at(ahead, until), resource_ids };
  };
  return { owner, manager, operator, farmer, book, slot };
}
const T1 = ["T-01", "SD-1", "OPERATOR"];

/** Work the operator finished and the farmer accepted, without the photo step. */
async function approved(s: Awaited<ReturnType<typeof setup>>, field_id: number, ahead: number, acres = "3", names = T1, service = "seed_drill") {
  const b = await s.book(field_id, { service });
  expect((await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, names, ahead))).status).toBe(200);
  const meter = String((await db.equipment.findUniqueOrThrow({ where: { code: names[0]! } })).meterHours);
  const job = (await post(s.operator, `/bookings/${b.id}/jobs`, { meter_start: meter })).body;
  const photo = await db.jobPhoto.create({ data: { jobId: job.id, filename: "f.jpg", contentType: "image/jpeg", storageKey: randomUUID(), uploadedById: s.operator.id } });
  const done = { checked: true, meter_end: String(Number(meter) + 3), idle_hours: "0", actual_acres: acres, photo_id: photo.id };
  expect((await post(s.operator, `/jobs/${job.id}/finish`, done, { "If-Match": '"1"' })).status).toBe(200);
  return { id: job.id as number, booking_id: b.id as number, approve: () => post(s.operator, `/jobs/${job.id}/approve`, { farmer_confirmed: true }, { "If-Match": '"2"' }) };
}

describe("rates and machines", () => {
  test("the owner changes a price and existing bookings keep theirs", async () => {
    const s = await setup();
    const { field_id } = await s.farmer("Ramesh");
    const old = await s.book(field_id);
    expect((await s.manager.call("PATCH", `${API}/rates/seed_drill`, { rate: "950" })).status).toBe(403);
    expect((await s.owner.call("PATCH", `${API}/rates/seed_drill`, { rate: "950" })).body).toMatchObject({ rate: "950.00", basis: "acre" });
    expect((await s.book(field_id)).rate).toBe("950.00");
    expect((await get(s.manager, `/bookings/${old.id}`)).booking.rate).toBe("900.00");
    await s.owner.call("PATCH", `${API}/rates/seed_drill`, { rate: "900" });
  });

  test("a machine in the workshop or out of use cannot be booked", async () => {
    const s = await setup();
    const mechanic = await signedIn("MECHANIC", "mechanic@x.example");
    const b = await s.book((await s.farmer("Ramesh")).field_id);
    const plan = await s.slot(b.id, T1);
    const ticket = await post(mechanic, "/mechanic/tickets", { machine_code: "T-01", kind: "breakdown", issue: "Belt" }); // the owner's machine is in the workshop list
    expect(ticket.status).toBe(201);
    expect(await post(s.manager, `/bookings/${b.id}/schedule`, plan)).toMatchObject({ status: 409, code: "RESOURCE_BUSY" });
    expect((await get(s.manager, "/equipment")).items.find((m: { code: string }) => m.code === "T-01")).toMatchObject({ status: "breakdown", issue: "Belt" });

    const second = await s.slot(b.id, ["T-02", "SD-1", "OPERATOR"]);
    const t2 = (await get(s.owner, "/equipment")).items.find((m: { code: string }) => m.code === "T-02").id;
    expect((await s.owner.call("PATCH", `${API}/equipment/${t2}`, { in_use: false })).body.status).toBe("out_of_use");
    expect((await post(s.manager, `/bookings/${b.id}/schedule`, second)).code).toBe("RESOURCE_BUSY");
    await s.owner.call("PATCH", `${API}/equipment/${t2}`, { in_use: true });
    expect((await post(s.manager, `/bookings/${b.id}/schedule`, second)).status).toBe(200);
    expect((await s.owner.call("PATCH", `${API}/equipment/${t2}`, { in_use: false })).code).toBe("MACHINE_BOOKED");
    // A machine added in the workshop is bookable, and readings stay the same on both sides.
    expect((await post(mechanic, "/mechanic/service-plans", { machine_code: "HV-9", machine_type: "Harvester", meter_hours: "10", next_service_hours: "100" })).status).toBe(201);
    await post(mechanic, "/mechanic/service-plans/HV-9/meter", { meter_hours: "12.5" });
    expect((await get(s.owner, "/equipment")).items.find((m: { code: string }) => m.code === "HV-9")).toMatchObject({ kind: "harvester", meter_hours: "12.50" });
  });
});

describe("requests", () => {
  test("a missed call waits until it is booked or closed with a reason", async () => {
    const s = await setup();
    const ramesh = await s.farmer("Ramesh");
    const missed = await post(s.manager, "/requests", { channel: "missed_call", phone: ramesh.phone });
    expect(missed).toMatchObject({ status: 201, body: { status: "new", farmer: { name: "Ramesh" } } });
    const other = (await post(s.manager, "/requests", { channel: "call", phone: "9111111111" })).body;
    expect((await post(s.manager, `/requests/${other.id}/close`, {})).status).toBe(422);
    expect((await post(s.manager, `/requests/${other.id}/callback`)).body.status).toBe("callback");
    expect((await post(s.manager, `/requests/${other.id}/close`, { reason: "Wrong number" })).body.status).toBe("closed");
    expect((await post(s.manager, "/bookings", { field_id: ramesh.field_id, service: "seed_drill", requested_date: day(1), request_id: other.id })).code).toBe("WRONG_STATUS");

    const booking = await s.book(ramesh.field_id, { request_id: missed.body.id });
    expect(booking.received_at).toBe(missed.body.received_at); // the queue counts from the call, not from the typing
    expect(await get(s.manager, "/requests")).toMatchObject({ items: [], counts: { open: 0, converted: 1, closed: 1 } });
    expect((await s.operator.call("GET", `${API}/requests`)).status).toBe(403);
  });

  test("the website form needs no account and a double click makes one request", async () => {
    const visitor = new Client();
    const form = { name: "Sunita", phone: "+91 90000 00102", village: "Depalpur", district: "Indore", machine: "seed_drill", crop: "Soybean", input_area: "5", unit: "bigha", wanted_date: day(2), is_group: false };
    const sent = await Promise.all([visitor.call("POST", `${API}/public/requests`, form)]);
    const again = await visitor.call("POST", `${API}/public/requests`, form);
    expect(sent[0]).toMatchObject({ status: 201, body: { request_id: again.body.request_id } });
    expect((await visitor.call("POST", `${API}/public/requests`, { ...form, phone: "12" })).status).toBe(422);
    expect((await visitor.call("POST", `${API}/public/requests`, { ...form, wanted_date: day(-1) })).code).toBe("PAST_DATE");
    const s = await setupOffice();
    expect((await get(s, "/requests")).items).toEqual([expect.objectContaining({ channel: "website", phone: "9000000102", input_area: "5", farmer: null })]);
  });
  const setupOffice = () => signedIn("MANAGER", "m@x.example");
});

describe("dispatch", () => {
  test("two managers cannot promise one tractor at the same moment", async () => {
    const s = await setup();
    const second = await signedIn("MANAGER", "second@x.example");
    await db.user.create({ data: { name: "OPERATOR 2", role: "OPERATOR", email: "o2@x.example", passwordHash: "unused" } });
    const [a, b] = [await s.book((await s.farmer("A")).field_id), await s.book((await s.farmer("B")).field_id)];
    const [planA, planB] = [await s.slot(a.id, T1), await s.slot(b.id, ["T-01", "SD-2", "OPERATOR 2"])];
    const both = await Promise.all([
      post(s.manager, `/bookings/${a.id}/schedule`, planA),
      post(second, `/bookings/${b.id}/schedule`, { ...planB, early_reason: "Test" }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.slot.count({ where: { active: true } })).toBe(3); // nothing of the loser was saved
    expect(await db.booking.count({ where: { status: "QUEUED" } })).toBe(1);
  });

  test("travel counts, approved leave counts, and jobs can follow each other", async () => {
    const s = await setup();
    const [a, b] = [await s.book((await s.farmer("A")).field_id), await s.book((await s.farmer("B", "Palia")).field_id)];
    expect((await post(s.manager, `/bookings/${a.id}/schedule`, await s.slot(a.id, T1))).status).toBe(200);
    // 09:00 to 09:30 is the drive back, and the next one needs 30 minutes to get there.
    expect((await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, T1, 1, "09:30", "11:00"))).code).toBe("RESOURCE_BUSY");
    expect((await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, T1, 1, "10:00", "11:00"))).status).toBe(200);

    const leave = await post(s.operator, "/leave", { from_date: day(3), to_date: day(3), reason: "Own field" });
    await post(s.manager, `/leave/${leave.body.id}/approve`);
    const c = await s.book((await s.farmer("C")).field_id);
    expect((await post(s.manager, `/bookings/${c.id}/schedule`, await s.slot(c.id, T1, 3))).code).toBe("RESOURCE_BUSY");
    const { resource_ids, ...time } = await s.slot(c.id, T1, 2);
    expect((await post(s.manager, `/bookings/${c.id}/schedule`, { ...time, resource_ids: resource_ids.slice(0, 2) })).code).toBe("WRONG_RESOURCES");
    expect((await post(s.manager, `/bookings/${c.id}/schedule`, { ...time, resource_ids, end_at: time.start_at })).code).toBe("BAD_TIME");
  });

  test("the queue is fair, needs a reason to skip, and rain keeps the place", async () => {
    const s = await setup();
    const [a, b] = [await s.book((await s.farmer("A")).field_id), await s.book((await s.farmer("B")).field_id)];
    expect([a.queue_place, b.queue_place]).toEqual([1, 2]);
    const early = await s.slot(b.id, T1);
    expect(await post(s.manager, `/bookings/${b.id}/schedule`, early)).toMatchObject({ status: 422, code: "REASON_REQUIRED" });
    expect((await post(s.manager, `/bookings/${b.id}/schedule`, { ...early, early_reason: "A asked to wait" })).status).toBe(200);
    expect((await post(s.manager, `/bookings/${a.id}/schedule`, await s.slot(a.id, T1, 2))).status).toBe(200);

    expect((await post(s.manager, "/bookings/requeue", { booking_ids: [a.id, b.id], reason: "Rain" })).status).toBe(200);
    const queue = (await get(s.manager, "/bookings?status=queued")).items;
    expect(queue.map((x: { id: number }) => x.id)).toEqual([a.id, b.id]);
    expect(queue[0]).toMatchObject({ wait_reason: "Rain", start_at: null, resource_ids: [] });
    expect(await db.slot.count({ where: { active: true } })).toBe(0);
    // All or none: b is not scheduled any more.
    expect((await post(s.manager, `/bookings/${a.id}/schedule`, await s.slot(a.id, T1))).status).toBe(200);
    expect((await post(s.manager, "/bookings/requeue", { booking_ids: [a.id, b.id], reason: "Rain" })).code).toBe("WRONG_STATUS");
    expect((await get(s.manager, `/bookings/${a.id}`)).booking.status).toBe("scheduled");
    expect((await get(s.manager, `/bookings/${b.id}`)).events.map((e: { action: string }) => e.action)).toEqual(["queued", "scheduled", "requeued"]);
    expect((await post(s.manager, `/bookings/${b.id}/cancel`, { reason: "Sold the field" })).body.status).toBe("cancelled");
  });

  test("a booking moves to a new time in one step, and a failed move changes nothing", async () => {
    const s = await setup();
    const [a, b] = [await s.book((await s.farmer("A")).field_id), await s.book((await s.farmer("B")).field_id)];
    await post(s.manager, `/bookings/${a.id}/schedule`, await s.slot(a.id, T1));
    await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, T1, 2));
    expect((await post(s.manager, `/bookings/${a.id}/schedule`, await s.slot(a.id, T1, 2))).code).toBe("RESOURCE_BUSY");
    expect((await get(s.manager, `/bookings/${a.id}`)).booking.start_at).toBe(new Date(at(1, "06:00")).toISOString());
    expect((await post(s.manager, `/bookings/${a.id}/schedule`, await s.slot(a.id, T1, 1, "07:00", "10:00"))).status).toBe(200); // overlaps only itself
  });

  test("a group shares one time and one rate", async () => {
    const s = await setup();
    const [a, b] = [await s.farmer("A"), await s.farmer("B")];
    const request = (await post(s.manager, "/requests", { channel: "call", phone: a.phone, is_group: true })).body;
    const waiting = await s.book(b.field_id);
    const group = (await post(s.manager, "/groups", { name: "Palia", contact_id: a.id, families: 20, service: "seed_drill", agreed_rate: "850", request_id: request.id })).body;
    const booked = [await s.book(a.field_id, { group_id: group.id }), await s.book(b.field_id, { group_id: group.id })];
    for (const x of booked) expect(x).toMatchObject({ rate: "850.00", received_at: request.received_at, group: { name: "Palia" } });
    expect(booked[1].queue_place).toBe(2); // before the booking that came in after the group asked
    expect((await get(s.manager, `/bookings/${waiting.id}`)).queue_place).toBe(3);
    expect((await get(s.manager, "/groups")).items[0].bookings).toHaveLength(2);
    expect((await post(s.manager, "/bookings", { field_id: a.field_id, service: "harvester", requested_date: day(1), group_id: group.id })).code).toBe("WRONG_SERVICE");
  });
});

describe("bills and payments", () => {
  test("3 acres cost 2,700. Paying 1,000 leaves 1,700, and a repeated payment counts once", async () => {
    const s = await setup();
    const { field_id } = await s.farmer("Ramesh");
    const job = await approved(s, field_id, 1);
    expect((await post(s.manager, "/invoices", { job_ids: [job.id] })).code).toBe("WRONG_STATUS"); // the farmer has not agreed yet
    await job.approve();
    expect((await db.servicePlan.findUniqueOrThrow({ where: { machine_code: "T-01" } })).meter_hours.toString()).toBe("103"); // the workshop sees the hours
    const bills = await Promise.all([1, 2].map(() => post(s.manager, "/invoices", { job_ids: [job.id] })));
    expect(bills.map((r) => r.status).sort()).toEqual([201, 409]); // never billed twice
    const bill = bills.find((r) => r.status === 201)!.body;
    expect(bill).toMatchObject({ total: "2700.00", balance: "2700.00", status: "unpaid", lines: [{ quantity: "3.00", rate: "900.00", basis: "acre" }] });

    const pay = { amount: "1000", method: "upi", reference: "demo-71" };
    const key = { "Idempotency-Key": "pay-1" };
    for (let i = 0; i < 2; i++) expect((await post(s.manager, `/invoices/${bill.id}/payments`, pay, key)).body).toMatchObject({ balance: "1700.00", status: "partial" });
    expect((await post(s.manager, `/invoices/${bill.id}/payments`, pay)).code).toBe("REFERENCE_USED");
    expect((await post(s.manager, `/invoices/${bill.id}/payments`, { amount: "100", method: "upi" })).status).toBe(422);
    expect((await post(s.manager, `/invoices/${bill.id}/payments`, { amount: "1700.01", method: "cash" })).code).toBe("TOO_MUCH");
    expect(await get(s.manager, "/invoices/summary")).toMatchObject({ billed_today: "2700.00", received_today: "1000.00", owed: "1700.00", owed_by_village: [{ village: "Sanwer", owed: "1700.00" }] });
    expect((await s.manager.call("PATCH", `${API}/invoices/${bill.id}`, { promised_on: day(10) })).body.promised_on).toBe(day(10));

    const last = await Promise.all([1, 2].map(() => post(s.manager, `/invoices/${bill.id}/payments`, { amount: "1700", method: "cash" })));
    expect(last.map((r) => r.status).sort()).toEqual([201, 422]); // two people cannot take the last payment
    expect((await get(s.manager, "/invoices?status=open")).items).toEqual([]);
    expect((await s.manager.call("PATCH", `${API}/invoices/${bill.id}`, { reminded: true })).code).toBe("ALREADY_PAID"); // reminders stop
    expect((await s.operator.call("GET", `${API}/invoices`)).status).toBe(403);
  });

  test("one bill holds several jobs of one farmer, and corrected acres are billed", async () => {
    const s = await setup();
    const [ramesh, sunita] = [await s.farmer("Ramesh"), await s.farmer("Sunita")];
    const [one, two, hers] = [await approved(s, ramesh.field_id, 1), await approved(s, ramesh.field_id, 2, "5"), await approved(s, sunita.field_id, 3)];
    await one.approve();
    await hers.approve();
    await post(s.operator, `/jobs/${two.id}/dispute`, { reason: "It is only 3 acres" }, { "If-Match": '"2"' });
    const settled = await post(s.manager, `/jobs/${two.id}/resolve-dispute`, { idle_hours: "0", actual_acres: "3.5", reason: "Measured again" }, { "If-Match": '"3"' });
    expect(settled.body).toMatchObject({ status: "approved", actual_acres: "3.50", farmer_confirmed: false });
    expect((await post(s.manager, "/invoices", { job_ids: [one.id, hers.id] })).code).toBe("MANY_FARMERS");
    expect((await post(s.manager, "/invoices", { job_ids: [one.id, two.id] })).body).toMatchObject({ total: "5850.00", lines: [{ amount: "2700.00" }, { amount: "3150.00" }] });
    expect((await get(s.manager, "/jobs?status=approved")).items.map((j: { id: number }) => j.id)).toEqual([hers.id]);
  });
});

describe("tools", () => {
  test("three days late are charged apart, and damage comes out of the deposit", async () => {
    const s = await setup();
    const farmer = await s.farmer("Sunita");
    const tool = (await post(s.owner, "/tools", { code: "bs-03", kind: "battery_sprayer" })).body;
    const give = { farmer_id: farmer.id, due_on: day(1), condition: "Good" };
    const both = await Promise.all([1, 2].map(() => post(s.manager, `/tools/${tool.id}/give`, give)));
    expect(both.map((r) => r.code ?? r.status).sort()).toEqual([201, "TOOL_OUT"]); // one sprayer, one farmer
    const loan = both.find((r) => r.status === 201)!.body;
    expect(loan).toMatchObject({ deposit: "1000.00", status: "out", days: 1 });

    // Four days pass: taken for one day, three days late.
    await db.$executeRaw`UPDATE tool_loans SET out_on = out_on - 4, due_on = due_on - 4`;
    expect((await get(s.manager, "/tools")).items[0]).toMatchObject({ status: "out", loan: { status: "overdue", late_days: 3, farmer: { name: "Sunita" } } });
    await s.owner.call("PATCH", `${API}/settings`, { tool_late_rate: "500" }); // a later price does not change this loan
    const back = await post(s.manager, `/tools/loans/${loan.id}/return`, { condition: "Cracked tank", damage: "250", method: "cash" });
    expect(back.body).toMatchObject({ status: "returned", hire: "300.00", late_charge: "900.00", collected: "1200.00", damage: "250.00", refund: "750.00" });
    expect((await post(s.manager, `/tools/loans/${loan.id}/return`, { condition: "Good", damage: "0", method: "cash" })).code).toBe("WRONG_STATUS");
    expect((await post(s.manager, `/tools/${tool.id}/give`, give)).code).toBe("TOOL_IN_REPAIR");
    await post(s.manager, `/tools/${tool.id}/repaired`);

    const second = (await post(s.manager, `/tools/${tool.id}/give`, give)).body;
    const lost = { condition: "Lost", damage: "1400", method: "upi" };
    expect((await post(s.manager, `/tools/loans/${second.id}/return`, lost)).status).toBe(422); // UPI needs its reference
    expect((await post(s.manager, `/tools/loans/${second.id}/return`, { ...lost, reference: "T-9" })).body).toMatchObject({ refund: "0.00", collected: "700.00" }); // 300 hire + 400 above the deposit
    await s.owner.call("PATCH", `${API}/settings`, { tool_late_rate: "300" });
    expect((await s.operator.call("GET", `${API}/tools`)).status).toBe(403);
  });
});

describe("tools on the bill", () => {
  const lend = async (s: Awaited<ReturnType<typeof setup>>, farmer_id: number, code: string) => {
    const tool = (await post(s.owner, "/tools", { code, kind: "water_pump" })).body;
    return (await post(s.manager, `/tools/${tool.id}/give`, { farmer_id, due_on: day(1), condition: "Good" })).body.id as number;
  };
  const back = (s: Awaited<ReturnType<typeof setup>>, loan: number, method: string) => post(s.manager, `/tools/loans/${loan}/return`, { condition: "Good", damage: "0", method });

  test("paid at once makes a paid bill, and paying later joins the unpaid bill", async () => {
    const s = await setup();
    const farmer = await s.farmer("Sunita");
    const cash = await back(s, await lend(s, farmer.id, "WP-1"), "cash");
    expect(await get(s.manager, `/invoices/${cash.body.invoice_id}`)).toMatchObject({ status: "paid", total: "300.00", lines: [], tools: [{ code: "WP-1", days: 1, hire: "300.00", late_days: 0, amount: "300.00" }], payments: [{ method: "cash" }] });

    const job = await approved(s, farmer.field_id, 1);
    await job.approve();
    const bill = (await post(s.manager, "/invoices", { job_ids: [job.id] })).body;
    const later = await back(s, await lend(s, farmer.id, "WP-2"), "later");
    expect(later.body.invoice_id).toBe(bill.id);
    expect(await get(s.manager, `/invoices/${bill.id}`)).toMatchObject({ total: "3000.00", balance: "3000.00", lines: [{ amount: "2700.00" }], tools: [{ code: "WP-2" }] });
    expect(await get(s.manager, "/invoices/summary")).toMatchObject({ owed: "3000.00", billed_today: "3300.00", received_today: "300.00" });
    expect(await get(s.owner, `/reports/money?from=${day(0)}`)).toMatchObject({ received_cash: "300.00", tool_income: "600.00", tool_returns: 2 });

    // A bill that was wrong about the job is cancelled, and the tool stays owed.
    await post(s.manager, `/invoices/${bill.id}/cancel`, { reason: "Wrong acres" });
    const [moved] = (await get(s.manager, "/invoices?status=open")).items;
    expect(moved).toMatchObject({ total: "300.00", lines: [], tools: [{ code: "WP-2" }] });
    expect((await post(s.manager, "/invoices", { job_ids: [job.id] })).status).toBe(201);
    await post(s.manager, `/invoices/${moved.id}/cancel`, { reason: "Pump never worked" }); // drops the charge
    expect((await get(s.manager, "/invoices/summary")).owed).toBe("2700.00");
    expect((await get(s.owner, `/reports/money?from=${day(0)}`)).tool_income).toBe("300.00");
  });

  test("a tool that is late and still out shows what it costs so far", async () => {
    const s = await setup();
    await lend(s, (await s.farmer("Ramesh")).id, "WP-1");
    expect(await get(s.manager, "/invoices/summary")).toMatchObject({ late_tools: 0, late_tools_owed: "0.00" });
    await db.$executeRaw`UPDATE tool_loans SET out_on = out_on - 8, due_on = due_on - 8`; // one day of hire, seven late
    expect(await get(s.manager, "/invoices/summary")).toMatchObject({ late_tools: 1, late_tools_owed: "2400.00", owed: "0.00" });
  });
});

describe("a whole group in one step", () => {
  test("new and saved families are booked together, or not at all", async () => {
    const s = await setup();
    const known = await s.farmer("Ramesh");
    const district_id = (await db.district.findFirstOrThrow()).id;
    const group = (await post(s.manager, "/groups", { name: "Palia", contact_id: known.id, families: 20, service: "seed_drill", agreed_rate: "850" })).body;
    const path = `/groups/${group.id}/bookings`;
    const shared = { requested_date: day(1), village: "Palia", district_id, unit: "bigha", crop: "Soybean" };
    const fresh = (n: number) => ({ phone: `98000000${10 + n}`, name: `Family ${n}`, size: "4.8" });

    const bad = await post(s.manager, path, { ...shared, rows: [fresh(1), { phone: "9800000099" }, fresh(1), { phone: "9800000098", name: "No field" }] });
    expect(bad).toMatchObject({ status: 422, code: "ROWS_TO_CORRECT" });
    expect(await db.farmer.count()).toBe(1); // nothing half saved
    expect(await db.booking.count()).toBe(0);

    const rows = [{ phone: known.phone }, ...Array.from({ length: 19 }, (_, n) => fresh(n))];
    const both = await Promise.all([1, 2].map(() => post(s.manager, path, { ...shared, rows })));
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]); // sent twice, booked once
    expect(both.find((r) => r.status === 201)!.body).toMatchObject({ added: 20 });
    const queue = (await get(s.manager, "/bookings?status=queued&limit=100")).items;
    expect(queue).toHaveLength(20);
    for (const b of queue) expect(b).toMatchObject({ rate: "850.00", received_at: group.received_at, group: { name: "Palia" }, field: { area_acres: "3.00" } });
    expect(await db.field.count()).toBe(20); // the saved farmer's field was used again
    expect((await s.operator.call("POST", API + path, {}, { "Idempotency-Key": "x" })).status).toBe(403);
  });
});

describe("breakdowns", () => {
  test("an operator's report reaches the mechanic, blocks the machine and finds the waiting farmers", async () => {
    const s = await setup();
    const mechanic = await signedIn("MECHANIC", "mechanic@x.example");
    const other = await signedIn("OPERATOR", "other@x.example");
    const [now, next] = [await s.book((await s.farmer("A")).field_id), await s.book((await s.farmer("B")).field_id)];
    await post(s.manager, `/bookings/${now.id}/schedule`, await s.slot(now.id, T1));
    await post(s.manager, `/bookings/${next.id}/schedule`, await s.slot(next.id, T1, 2));
    const report = { booking_id: now.id, issue: "Belt snapped" };
    expect((await post(other, "/breakdowns", report)).status).toBe(404); // not their work
    expect((await post(s.operator, "/breakdowns", report)).body).toMatchObject({ equipment: "T-01", waiting_bookings: 1 });
    expect((await post(s.operator, "/breakdowns", report)).code).toBe("ALREADY_REPORTED");
    expect((await get(mechanic, "/mechanic/dashboard")).tickets).toEqual([expect.objectContaining({ machine_code: "T-01", status: "reported", issue: "Belt snapped", location: "Sanwer, A" })]);

    const machine = (await get(s.manager, "/equipment")).items.find((m: { code: string }) => m.code === "T-01");
    expect(machine).toMatchObject({ status: "breakdown", booking_ids: [now.id, next.id] });
    const waiting = (await get(s.manager, `/bookings?status=scheduled&equipment_id=${machine.id}`)).items.map((b: { id: number }) => b.id);
    expect(waiting).toEqual([now.id, next.id]);
    await post(s.manager, "/bookings/requeue", { booking_ids: waiting, reason: "T-01 broke down" });
    expect((await post(s.manager, `/bookings/${next.id}/schedule`, { ...(await s.slot(next.id, T1, 2)), early_reason: "x" })).code).toBe("RESOURCE_BUSY");
  });
});

describe("operator pay and the owner's figures", () => {
  test("approved hours are paid once at the wage the owner saw", async () => {
    const s = await setup();
    const { field_id } = await s.farmer("Ramesh");
    const [one, two] = [await approved(s, field_id, 1), await approved(s, field_id, 2)];
    await one.approve();
    const due = await get(s.owner, "/pay");
    expect(due).toMatchObject({ wage: "120.00", items: [{ name: "OPERATOR", jobs: 1, hours: "3.00", amount: "360.00" }] });
    expect((await s.manager.call("GET", `${API}/pay`)).status).toBe(403);
    await two.approve();
    expect((await post(s.owner, "/pay", { operator_id: s.operator.id, amount: "360.00" })).code).toBe("AMOUNT_CHANGED"); // more work was approved meanwhile
    const paid = await Promise.all([1, 2].map(() => post(s.owner, "/pay", { operator_id: s.operator.id, amount: "720.00" })));
    expect(paid.map((r) => r.code ?? r.status).sort()).toEqual([201, "NOTHING_TO_PAY"]);
    expect(await get(s.operator, "/pay")).toMatchObject({ items: [{ amount: "0.00" }], payouts: [{ hours: "6.00", amount: "720.00" }] });
  });

  test("income less diesel, repairs and wages for each machine", async () => {
    const s = await setup();
    const job = await approved(s, (await s.farmer("Ramesh")).field_id, 1);
    await job.approve();
    await approved(s, (await s.farmer("Sunita")).field_id, 2); // not agreed yet, so it does not count
    await post(s.operator, "/fuel", { job_id: job.id, litres: "10", cost: "900" });
    const report = await get(s.owner, `/reports/money?from=${day(0)}`);
    expect(report).toMatchObject({ available_hours: 8, jobs: 1, income: "2700.00", diesel: "900.00", wages: "360.00", left: "1440.00", billed: "0.00" });
    expect(report.machines).toEqual([
      { code: "T-01", kind: "tractor", jobs: 1, hours: "3.00", busy_percent: 37.5, income: "2700.00", diesel: "900.00", repairs: "0.00", wages: "360.00", cost: "1260.00", left: "1440.00" },
      expect.objectContaining({ code: "T-02", jobs: 0, busy_percent: 0, left: "0.00" }),
    ]);
    expect((await get(s.owner, `/reports/money?from=${day(-1)}&to=${day(20)}`)).available_hours).toBe(16); // days to come are not idle
    expect((await s.owner.call("GET", `${API}/reports/money?from=${day(1)}`)).code).toBe("BAD_PERIOD");
    expect((await s.manager.call("GET", `${API}/reports/money?from=${day(0)}`)).status).toBe(403);
  });
});

describe("after the harvest", () => {
  test("every harvest asks for a straw reaper until it is booked or refused", async () => {
    const s = await setup();
    for (const [code, kind] of [["HV-1", "harvester"], ["SR-1", "straw_reaper"]]) await post(s.owner, "/equipment", { code, kind, meter_hours: "10", next_service_hours: "100" });
    const farmer = await s.farmer("Ramesh");
    const job = await approved(s, farmer.field_id, 1, "3", ["HV-1", "OPERATOR"], "harvester");
    expect((await get(s.manager, "/follow-ups")).items).toEqual([]);
    await job.approve();
    const list = await get(s.manager, "/follow-ups");
    expect(list).toMatchObject({ waiting: 1, items: [{ status: "open", acres: "3.00", farmer: { name: "Ramesh" }, booking: null }] });
    const { id } = list.items[0];
    expect((await post(s.manager, `/follow-ups/${id}/status`, { status: "callback" })).body.status).toBe("callback");
    const order = { field_id: farmer.field_id, requested_date: day(3), follow_up_id: id };
    expect((await post(s.manager, "/bookings", { ...order, service: "rotavator" })).code).toBe("WRONG_SERVICE");
    const reaper = (await post(s.manager, "/bookings", { ...order, service: "straw_reaper" })).body;
    expect((await get(s.manager, "/follow-ups")).items[0]).toMatchObject({ status: "booked", booking: { id: reaper.id } });
    expect((await post(s.manager, `/follow-ups/${id}/status`, { status: "declined" })).code).toBe("WRONG_STATUS");
    await post(s.manager, `/bookings/${reaper.id}/cancel`, { reason: "Changed mind" });
    expect((await get(s.manager, "/follow-ups"))).toMatchObject({ waiting: 1, items: [{ status: "open", booking: null }] });
  });
});

describe("the farmer's own pages", () => {
  test("asks for a machine, follows the queue, approves the work and sees the bill, all only their own", async () => {
    const s = await setup();
    const link = async (name: string, email: string) => {
      const record = await s.farmer(name);
      const account = await signedIn("FARMER", email);
      await db.farmer.update({ where: { id: record.id }, data: { userId: account.id } });
      return { ...record, account };
    };
    const [ramesh, sunita] = [await link("Ramesh", "r@x.example"), await link("Sunita", "s@x.example")];
    const ask = { field_id: ramesh.field_id, machine: "seed_drill", wanted_date: day(1) };
    expect((await post(sunita.account, "/me/rentals/requests", ask)).status).toBe(404); // not their field
    const asked = (await post(ramesh.account, "/me/rentals/requests", ask)).body;
    const extra = (await post(ramesh.account, "/me/rentals/requests", { ...ask, machine: "tool" })).body;
    expect((await post(sunita.account, `/me/rentals/requests/${extra.id}/cancel`)).status).toBe(404);
    expect((await post(ramesh.account, `/me/rentals/requests/${extra.id}/cancel`)).status).toBe(200);
    expect((await get(s.manager, "/requests")).items).toEqual([expect.objectContaining({ id: asked.id, channel: "website", field_id: ramesh.field_id, farmer: expect.objectContaining({ name: "Ramesh" }) })]);

    const before = await s.book(sunita.field_id);
    await db.booking.update({ where: { id: before.id }, data: { receivedAt: new Date(Date.now() - DAY) } });
    const waiting = await s.book(ramesh.field_id, { request_id: asked.id });
    const mine = await get(ramesh.account, "/me/rentals");
    expect(mine).toMatchObject({ requests: [], bookings: [{ booking: { id: waiting.id }, queue_place: 2, ahead: [{ village: "Sanwer" }] }] });
    expect(JSON.stringify(mine)).not.toContain("Sunita"); // the queue is open, the names are not
    await post(s.manager, `/bookings/${waiting.id}/cancel`, { reason: "Test" });
    await post(s.manager, `/bookings/${before.id}/cancel`, { reason: "Test" });

    const job = await approved(s, ramesh.field_id, 1);
    const agree = (c: Client) => post(c, `/jobs/${job.id}/approve`, { farmer_confirmed: true }, { "If-Match": '"2"' });
    expect((await agree(sunita.account)).status).toBe(404);
    expect((await agree(ramesh.account)).body).toMatchObject({ status: "approved", approval_basis: "farmer", approved_by: ramesh.account.id });
    expect((await post(ramesh.account, `/jobs/${job.id}/finish`, {}, { "If-Match": '"3"' })).status).toBe(403);
    const bill = (await post(s.manager, "/invoices", { job_ids: [job.id] })).body;
    expect((await get(ramesh.account, "/me/rentals")).invoices).toEqual([expect.objectContaining({ id: bill.id, balance: "2700.00" })]);
    expect((await get(sunita.account, "/me/rentals")).invoices).toEqual([]);
    expect((await ramesh.account.call("GET", `${API}/invoices/${bill.id}`)).status).toBe(403);
  });
});

describe("correcting mistakes", () => {
  test("a wrong payment and a wrong bill are cancelled with a reason, and the work is billed again", async () => {
    const s = await setup();
    const job = await approved(s, (await s.farmer("Ramesh")).field_id, 1);
    await job.approve();
    const bill = (await post(s.manager, "/invoices", { job_ids: [job.id] })).body;
    const pay = { amount: "1000", method: "upi", reference: "U-1" };
    const paid = (await post(s.manager, `/invoices/${bill.id}/payments`, pay)).body;
    expect((await post(s.manager, `/invoices/${bill.id}/cancel`, { reason: "Wrong acres" })).code).toBe("BILL_HAS_PAYMENTS");
    const undo = `/invoices/${bill.id}/payments/${paid.payments[0].id}/cancel`;
    expect((await post(s.manager, undo, {})).status).toBe(422);
    const twice = await Promise.all([1, 2].map(() => post(s.manager, undo, { reason: "Typed twice" })));
    expect(twice.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await get(s.manager, `/invoices/${bill.id}`))).toMatchObject({ balance: "2700.00", payments: [], status: "unpaid" });
    expect((await post(s.manager, `/invoices/${bill.id}/payments`, pay)).status).toBe(201); // the reference is free again
    await post(s.manager, `/invoices/${bill.id}/payments/${paid.payments[0].id + 1}/cancel`, { reason: "Other farmer" });

    expect((await post(s.manager, `/jobs/${job.id}/correct`, { idle_hours: "0", reason: "x" }, { "If-Match": '"4"' })).code).toBe("WRONG_STATUS"); // still billed
    expect((await post(s.manager, `/invoices/${bill.id}/cancel`, { reason: "Wrong acres" })).body).toMatchObject({ status: "cancelled", cancel_reason: "Wrong acres" });
    expect((await post(s.manager, `/invoices/${bill.id}/payments`, pay)).code).toBe("BILL_CANCELLED");
    const fixed = await post(s.manager, `/jobs/${job.id}/correct`, { idle_hours: "0", actual_acres: "2.5", reason: "Measured again" }, { "If-Match": '"5"' });
    expect(fixed.body).toMatchObject({ actual_acres: "2.50", farmer_confirmed: false, approval_basis: "dispute_resolution" });
    expect((await post(s.manager, "/invoices", { job_ids: [job.id] })).body.total).toBe("2250.00");
    expect(await get(s.manager, "/invoices/summary")).toMatchObject({ billed_today: "2250.00", received_today: "0.00", owed: "2250.00" });
    expect((await get(s.manager, "/invoices?status=cancelled")).items).toHaveLength(1);
  });

  test("a wrong diesel fill leaves the totals", async () => {
    const s = await setup();
    const machine = (await get(s.manager, "/equipment")).items.find((m: { code: string }) => m.code === "T-01").id;
    const fill = (await post(s.manager, "/fuel", { equipment_id: machine, litres: "400", cost: "36000" })).body;
    expect((await post(s.operator, `/fuel/${fill.id}/cancel`, { reason: "x" })).status).toBe(403);
    expect((await post(s.manager, `/fuel/${fill.id}/cancel`, { reason: "It was 40" })).status).toBe(200);
    expect((await get(s.manager, "/fuel")).items).toEqual([]);
    expect((await get(s.owner, `/reports/money?from=${day(0)}`)).diesel).toBe("0.00");
  });

  test("a waiting booking changes without losing its place", async () => {
    const s = await setup();
    const [ramesh, sunita] = [await s.farmer("Ramesh"), await s.farmer("Sunita")];
    const [a, b] = [await s.book(ramesh.field_id), await s.book(sunita.field_id)];
    const larger = (await post(s.manager, `/farmers/${ramesh.id}/fields`, { crop: "Wheat", input_area: "8", unit: "bigha" })).body;
    const changed = await post(s.manager, `/bookings/${a.id}/change`, { field_id: larger.id, requested_date: day(4) });
    expect(changed.body).toMatchObject({ received_at: a.received_at, requested_date: day(4), rate: "900.00", field: { area_acres: "5.00", crop: "Wheat" } });
    expect((await get(s.manager, `/bookings/${a.id}`))).toMatchObject({ queue_place: 1, events: [{ action: "queued" }, { action: "changed", detail: `field: 5.00 acres, wanted: ${day(4)}` }] });
    expect((await post(s.manager, `/bookings/${a.id}/change`, { service: "rotavator" })).body).toMatchObject({ basis: "hour", rate: "1000.00" });
    expect((await post(s.manager, `/bookings/${a.id}/change`, { field_id: sunita.field_id })).status).toBe(404); // someone else's field
    await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, T1));
    expect((await post(s.manager, `/bookings/${b.id}/change`, { requested_date: day(4) })).code).toBe("WRONG_STATUS");
  });
});

describe("the workshop, seen from the office", () => {
  test("shows progress, the missing part and when the machine is back", async () => {
    const s = await setup();
    const mechanic = await signedIn("MECHANIC", "mechanic@x.example");
    const part = (await post(mechanic, "/mechanic/parts", { name: "Belt", fits: "T-01", stock: 0, minimum: 2, unit_price: "1250" })).body;
    const ticket = (await post(mechanic, "/mechanic/tickets", { machine_code: "T-01", kind: "breakdown", issue: "Belt snapped" })).body;
    await post(mechanic, `/mechanic/tickets/${ticket.id}/status`, { status: "in_repair" });
    await post(mechanic, `/mechanic/tickets/${ticket.id}/status`, { status: "waiting_for_part", needed_part_id: part.id, ready_at: at(2, "18:00") });
    const seen = await get(s.manager, "/repairs");
    expect(seen.open).toEqual([expect.objectContaining({ machine_code: "T-01", status: "waiting_for_part", needed_part: { name: "Belt", stock: 0 }, ready_at: new Date(at(2, "18:00")).toISOString(), reported_by: "MECHANIC" })]);
    expect(seen.open[0].steps).toHaveLength(3);
    expect(seen.parts_low).toEqual([{ name: "Belt", fits: "T-01", stock: 0, minimum: 2 }]);
    expect((await s.operator.call("GET", `${API}/repairs`)).status).toBe(403);
  });
});

describe("the old khata", () => {
  test("farmers, fields and dues come in once, and bad rows are named", async () => {
    const s = await setup();
    const known = await s.farmer("Ramesh");
    const row = { name: "Sunita", phone: "+91 90000 00102", village: "Depalpur", district: "indore", crop: "Wheat", size: "4.8", unit: "bigha", old_due: "5000", due_since: day(-60) };
    const rows = [
      row,
      { ...row, crop: "Soybean", size: "2", unit: "acre", old_due: "" }, // her second field
      { name: "Ramesh again", phone: known.phone, village: "X", district: "Indore", crop: "Wheat", size: "9", unit: "acre", old_due: "700", due_since: "" },
      { ...row, phone: "123" },
      { ...row, phone: "9000000103", district: "Nowhere" },
    ];
    const first = await post(s.manager, "/farmers/import", { rows });
    expect(first.body).toMatchObject({ farmers: 1, known: 1, fields: 2, dues: 2 });
    expect(first.body.problems.map((p: { row: number }) => p.row)).toEqual([4, 5]);
    expect((await post(s.manager, "/farmers/import", { rows })).body).toMatchObject({ farmers: 0, known: 2, fields: 0, dues: 0 });
    expect(await get(s.manager, `/farmers/${known.id}`)).toMatchObject({ name: "Ramesh", field_count: 1 }); // saved details stay
    expect((await get(s.manager, "/farmers?search=9000000102")).items[0]).toMatchObject({ field_count: 2, total_acres: "5.00" });

    const summary = await get(s.manager, "/invoices/summary");
    expect(summary).toMatchObject({ owed: "5700.00", billed_today: "0.00", open_bills: 2 }); // owed, but not new income
    const due = (await get(s.manager, "/invoices?search=Sunita")).items[0];
    expect(due).toMatchObject({ old_due: true, lines: [], total: "5000.00" });
    expect((await post(s.manager, `/invoices/${due.id}/payments`, { amount: "5000", method: "cash" })).body.status).toBe("paid");
    expect((await post(s.manager, "/invoices/old-dues", { farmer_id: known.id, amount: "300", note: "Page 14" })).body).toMatchObject({ old_due: true, note: "Page 14" });
  });
});

describe("messages and the log", () => {
  const waiting = async (c: Client) => (await get(c, "/messages")).items.map((m: { kind: string }) => m.kind);
  test("each farmer has one message to share, about how things are now", async () => {
    const s = await setup();
    const b = await s.book((await s.farmer("Ramesh")).field_id);
    expect(await waiting(s.manager)).toEqual(["queued"]);
    await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, T1));
    const [confirmed] = (await get(s.manager, "/messages")).items;
    expect(confirmed).toMatchObject({ kind: "confirmed", farmer: { name: "Ramesh" }, booking: { status: "scheduled" } });
    expect((await post(s.manager, `/messages/${confirmed.id}/sent`)).status).toBe(200);
    expect((await post(s.manager, `/messages/${confirmed.id}/sent`)).code).toBe("WRONG_STATUS");
    await post(s.manager, "/bookings/requeue", { booking_ids: [b.id], reason: "Rain" });
    expect((await get(s.manager, "/messages")).items).toEqual([expect.objectContaining({ kind: "rain", was_at: new Date(at(1, "06:00")).toISOString(), queue_place: 1 })]);
    await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, T1));
    await post(s.operator, "/breakdowns", { booking_id: b.id, issue: "Belt" });
    await post(s.manager, "/bookings/requeue", { booking_ids: [b.id], reason: "T-01 broke down" });
    expect(await waiting(s.manager)).toEqual(["breakdown"]);
    await post(s.manager, `/bookings/${b.id}/cancel`, { reason: "Sold" });
    expect(await waiting(s.manager)).toEqual(["cancelled"]);
    expect((await get(s.manager, "/messages?status=sent")).items).toEqual([expect.objectContaining({ kind: "confirmed", sent_by: "MANAGER" })]);
  });

  test("reminders go to unpaid bills until they are paid, not every day and not before a promised day", async () => {
    const s = await setup();
    const [a, b, c] = [await s.farmer("A"), await s.farmer("B"), await s.farmer("C")];
    const due = async (id: number) => (await post(s.manager, "/invoices/old-dues", { farmer_id: id, amount: "500" })).body.id as number;
    const [one, two, three] = [await due(a.id), await due(b.id), await due(c.id)];
    await s.manager.call("PATCH", `${API}/invoices/${two}`, { promised_on: day(9) });
    expect((await post(s.manager, "/messages/reminders")).body.created).toBe(2);
    expect((await post(s.manager, "/messages/reminders")).body.created).toBe(0); // still waiting to be shared
    await post(s.manager, `/invoices/${three}/payments`, { amount: "500", method: "cash" });
    const list = (await get(s.manager, "/messages")).items;
    expect(list).toEqual([expect.objectContaining({ kind: "reminder", invoice: expect.objectContaining({ id: one }) })]);
    await post(s.manager, `/messages/${list[0].id}/sent`);
    expect((await get(s.manager, `/invoices/${one}`)).reminded_at).not.toBeNull();
    expect((await post(s.manager, "/messages/reminders")).body.created).toBe(0); // reminded this week
  });

  test("the owner reads who changed what and why", async () => {
    const s = await setup();
    const b = await s.book((await s.farmer("Ramesh")).field_id);
    await post(s.manager, `/bookings/${b.id}/cancel`, { reason: "Sold the field" }, { "Idempotency-Key": "once" });
    await post(s.manager, `/bookings/${b.id}/cancel`, { reason: "Sold the field" }, { "Idempotency-Key": "once" });
    await s.owner.call("PATCH", `${API}/rates/seed_drill`, { rate: "950" });
    await s.owner.call("PATCH", `${API}/rates/seed_drill`, { rate: "900" });
    const log = (await get(s.owner, "/activity")).items;
    expect(log[0]).toMatchObject({ action: "rates/change", detail: "seed drill: ₹950.00 to ₹900", user: "OWNER" });
    expect(log.filter((x: { action: string }) => x.action === "bookings/:id/cancel")).toEqual([expect.objectContaining({ record_id: b.id, detail: "Sold the field", role: "manager" })]); // a retry is one change
    expect((await get(s.owner, "/activity?search=sold")).items).toHaveLength(1);
    expect((await s.manager.call("GET", `${API}/activity`)).status).toBe(403);
  });
});

test("diesel far above normal is pointed out", async () => {
  const s = await setup();
  const job = await approved(s, (await s.farmer("Ramesh")).field_id, 1); // 3 hours, so 18 litres is normal
  const machines = (await get(s.manager, "/equipment")).items;
  const id = (code: string) => machines.find((m: { code: string }) => m.code === code).id;
  await post(s.operator, "/fuel", { job_id: job.id, litres: "20", cost: "1800" });
  const check = async () => (await get(s.manager, `/reports/diesel?from=${day(0)}`)).machines;
  expect(await check()).toEqual([{ code: "T-01", kind: "tractor", hours: "3.00", litres: "20.00", litres_per_hour: "6.7", expected_litres: "18.0", no_job_litres: "0.00", extra_litres: "2.0", high: false }]);
  await post(s.manager, "/fuel", { equipment_id: id("T-01"), litres: "15", cost: "1350" });
  await post(s.manager, "/fuel", { equipment_id: id("T-02"), litres: "5", cost: "450" }); // no work at all
  expect(await check()).toMatchObject([{ code: "T-01", no_job_litres: "15.00", extra_litres: "17.0", high: true }, { code: "T-02", litres_per_hour: null, high: true }]);
});

describe("money in the field", () => {
  test("the operator takes cash after the farmer agrees, for their own job only", async () => {
    const s = await setup();
    const other = await signedIn("OPERATOR", "other@x.example");
    const job = await approved(s, (await s.farmer("Ramesh")).field_id, 1);
    const path = `/jobs/${job.id}/collect`;
    expect((await post(s.operator, path, { amount: "1000", method: "cash" })).code).toBe("WRONG_STATUS");
    await job.approve();
    expect((await post(other, path, { amount: "1000", method: "cash" })).status).toBe(404);
    expect((await post(s.operator, path, { amount: "2700.01", method: "cash" })).code).toBe("TOO_MUCH");
    expect(await db.invoice.count()).toBe(0); // a refused payment leaves no bill behind
    const key = { "Idempotency-Key": "cash-1" };
    for (let i = 0; i < 2; i++) expect((await post(s.operator, path, { amount: "1000", method: "cash" }, key)).body).toMatchObject({ total: "2700.00", balance: "1700.00" });
    expect((await post(s.operator, path, { amount: "700", method: "upi", reference: "F-1" })).body.balance).toBe("1000.00"); // the same bill
    expect((await get(s.operator, `/bookings/${job.booking_id}/work`)).bill).toMatchObject({ balance: "1000.00" });
    expect((await get(s.manager, "/invoices")).items).toEqual([expect.objectContaining({ balance: "1000.00", payments: [expect.objectContaining({ received_by: "OPERATOR" }), expect.objectContaining({ method: "upi" })] })]);
  });
});

describe("finding the field", () => {
  test("a field has a name the operator sees, and each village its drive", async () => {
    const s = await setup();
    const ramesh = await s.farmer("Ramesh");
    const well = (await post(s.manager, `/farmers/${ramesh.id}/fields`, { name: "Near the well", crop: "Wheat", input_area: "2", unit: "acre" })).body;
    const b = await s.book(well.id);
    const span = `start_at=${encodeURIComponent(at(1, "06:00"))}&end_at=${encodeURIComponent(at(1, "09:00"))}`;
    expect(await get(s.manager, `/bookings/${b.id}/options?${span}`)).toMatchObject({ travel_minutes: 30, travel_saved: false });
    await post(s.manager, `/bookings/${b.id}/schedule`, { ...(await s.slot(b.id, T1)), travel_minutes: 50 });
    expect((await get(s.operator, `/bookings/${b.id}/work`)).booking).toMatchObject({ field: { name: "Near the well" }, leave_at: new Date(at(1, "05:10")).toISOString() });
    // The first drive is remembered. A different one later only changes that booking.
    expect(await get(s.manager, "/villages")).toEqual({ default_minutes: 30, drives: [], items: [{ name: "Sanwer", farmers: 1, travel_minutes: 50 }] });
    const c = await s.book(ramesh.field_id);
    expect(await get(s.manager, `/bookings/${c.id}/options?${span}`)).toMatchObject({ travel_minutes: 50, travel_saved: true });
    await post(s.manager, `/bookings/${c.id}/schedule`, { ...(await s.slot(c.id, T1, 2)), travel_minutes: 10 });
    expect((await s.manager.call("PUT", `${API}/villages`, { name: " SANWER ", travel_minutes: 40 })).status).toBe(200);
    expect((await get(s.manager, "/villages")).items[0].travel_minutes).toBe(40);
    expect((await s.manager.call("PUT", `${API}/villages`, { name: "Sanwer", travel_minutes: 500 })).status).toBe(422);
  });
});

describe("loans and the subsidy", () => {
  const machine = async (s: Awaited<ReturnType<typeof setup>>) => (await get(s.owner, "/equipment")).items.find((m: { code: string }) => m.code === "T-01").id;
  test("each instalment is paid once, and a short month does not move the day", async () => {
    const s = await setup();
    const loan = (await post(s.owner, "/loans", { equipment_id: await machine(s), bank: "SBI", emi: "18500", next_due: "2027-01-31", left: 3 })).body;
    const pay = (due_on: string) => post(s.owner, `/loans/${loan.id}/payments`, { due_on });
    const twice = await Promise.all([pay("2027-01-31"), pay("2027-01-31")]);
    expect(twice.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await pay("2027-02-28")).body).toMatchObject({ next_due: "2027-03-31", left: 1 });
    expect((await post(s.owner, `/loans/${loan.id}/payments/undo`, { due_on: "2027-01-31", reason: "x" })).code).toBe("WRONG_STATUS"); // only the last one
    expect((await post(s.owner, `/loans/${loan.id}/payments/undo`, { due_on: "2027-02-28", reason: "Bounced" })).body).toMatchObject({ next_due: "2027-02-28", left: 2 });
    await pay("2027-02-28");
    expect((await pay("2027-03-31")).body).toMatchObject({ status: "paid", left: 0, next_due: null });
    expect((await pay("2027-04-30")).code).toBe("WRONG_STATUS");
    expect((await get(s.owner, `/reports/money?from=${day(0)}`)).loan_payments).toBe("55500.00");
    expect((await s.manager.call("GET", `${API}/loans`)).status).toBe(403);
  });

  test("the 40% claim moves step by step until the money arrives", async () => {
    const s = await setup();
    const equipment_id = await machine(s);
    const claim = (await post(s.owner, "/subsidies", { equipment_id, price: "2400000", applied_on: day(-60) })).body;
    expect(claim).toMatchObject({ percent: 40, claim: "960000.00", stage: "applied", next_stage: "papers_checked" });
    expect((await post(s.owner, "/subsidies", { equipment_id, price: "1", applied_on: day(0) })).code).toBe("ALREADY_EXISTS");
    const step = (stage: string, extra = {}) => post(s.owner, `/subsidies/${claim.id}/steps`, { stage, done_on: day(-10), ...extra });
    expect((await step("approved")).code).toBe("WRONG_STATUS");
    expect((await step("papers_checked", { done_on: day(-61) })).code).toBe("BAD_PERIOD");
    for (const stage of ["papers_checked", "inspected", "approved"]) expect((await step(stage)).status).toBe(201);
    expect((await step("received")).status).toBe(422); // how much?
    expect((await step("received", { received: "950000" })).body).toMatchObject({ stage: "received", received: "950000.00", next_stage: null });
    expect((await step("rejected")).code).toBe("WRONG_STATUS");
    expect((await s.manager.call("GET", `${API}/subsidies`)).status).toBe(403);
  });
});

describe("when the day goes wrong", () => {
  test("work nobody started is easy to find and move", async () => {
    const s = await setup();
    const [late, next] = [await s.book((await s.farmer("A")).field_id), await s.book((await s.farmer("B")).field_id)];
    for (const [b, ahead] of [[late, 1], [next, 2]] as const) await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, T1, ahead));
    const ids = async () => (await get(s.manager, "/bookings?late=true")).items.map((b: { id: number }) => b.id);
    expect(await ids()).toEqual([]);
    await db.booking.update({ where: { id: late.id }, data: { startAt: new Date(Date.now() - DAY), endAt: new Date(Date.now() - DAY + 3_600_000) } });
    expect(await ids()).toEqual([late.id]);
  });

  test("a job moves to another tractor, and hours, bill, pay and profit stay right", async () => {
    const s = await setup();
    const b = await s.book((await s.farmer("Ramesh")).field_id, { service: "rotavator" });
    await post(s.manager, `/bookings/${b.id}/schedule`, await s.slot(b.id, ["T-01", "OPERATOR"]));
    const t2 = (await s.slot(b.id, ["T-02"])).resource_ids[0];
    const until = new Date(Date.now() + 3 * 3_600_000).toISOString();
    const swap = { resource_id: t2, old_meter_end: "102", new_meter_start: "100", until };
    expect((await post(s.manager, `/bookings/${b.id}/swap`, swap)).code).toBe("WRONG_STATUS"); // not started
    const job = (await post(s.operator, `/bookings/${b.id}/jobs`, { meter_start: "100" })).body;
    await post(s.operator, "/breakdowns", { booking_id: b.id, issue: "Clutch" });
    expect((await post(s.operator, `/bookings/${b.id}/swap`, swap)).status).toBe(403);
    expect((await post(s.manager, `/bookings/${b.id}/swap`, { ...swap, old_meter_end: "99" })).code).toBe("METER_TOO_LOW");
    const drill = (await db.resource.findFirstOrThrow({ where: { equipment: { code: "SD-1" } } })).id;
    expect((await post(s.manager, `/bookings/${b.id}/swap`, { ...swap, resource_id: drill })).code).toBe("WRONG_RESOURCES");
    expect((await post(s.manager, `/bookings/${b.id}/swap`, swap)).body).toMatchObject({ status: "in_progress", meter: { equipment: "T-02" } });
    expect((await post(s.manager, `/bookings/${b.id}/swap`, { ...swap, resource_id: t2 })).status).toBe(422); // already on it

    // 2 hours on T-01 and 1 on T-02, half an hour lost.
    const photo = await db.jobPhoto.create({ data: { jobId: job.id, filename: "f.jpg", contentType: "image/jpeg", storageKey: randomUUID(), uploadedById: s.operator.id } });
    const done = await post(s.operator, `/jobs/${job.id}/finish`, { meter_end: "101", idle_hours: "0.5", idle_reason: "Clutch", actual_acres: "3", photo_id: photo.id }, { "If-Match": '"2"' });
    expect(done.body).toMatchObject({ earlier_hours: "2.00", billing: { quantity: "2.50", amount: "2500.00" } });
    await post(s.operator, `/jobs/${job.id}/approve`, { farmer_confirmed: true }, { "If-Match": '"3"' });
    expect((await post(s.manager, "/invoices", { job_ids: [job.id] })).body).toMatchObject({ total: "2500.00", lines: [{ earlier_hours: "2.00" }] });
    expect((await get(s.owner, "/pay")).items[0]).toMatchObject({ hours: "3.00", amount: "360.00" });
    const report = await get(s.owner, `/reports/money?from=${day(0)}`);
    expect(report).toMatchObject({ jobs: 1, hours: "3.00", income: "2500.00", wages: "360.00" });
    expect(report.machines).toMatchObject([{ code: "T-01", jobs: 1, hours: "2.00", income: "1666.67" }, { code: "T-02", jobs: 1, hours: "1.00", income: "833.33" }]);
    expect((await db.servicePlan.findUniqueOrThrow({ where: { machine_code: "T-01" } })).meter_hours.toString()).toBe("102");
  });

  test("cash an operator carries reaches the office once", async () => {
    const s = await setup();
    const job = await approved(s, (await s.farmer("Ramesh")).field_id, 1);
    await job.approve();
    await post(s.operator, `/jobs/${job.id}/collect`, { amount: "1000", method: "cash" });
    await post(s.operator, `/jobs/${job.id}/collect`, { amount: "500", method: "upi", reference: "C-1" }); // UPI is in the bank already
    const bill = (await get(s.manager, "/invoices")).items[0];
    await post(s.manager, `/invoices/${bill.id}/payments`, { amount: "100", method: "cash" }); // paid at the office
    expect((await get(s.operator, "/cash")).items).toEqual([expect.objectContaining({ amount: "1000.00", payments: [expect.objectContaining({ farmer: "Ramesh" })] })]);
    const take = (amount: string) => post(s.manager, "/cash", { operator_id: s.operator.id, amount });
    expect((await take("900.00")).code).toBe("AMOUNT_CHANGED");
    expect((await post(s.operator, "/cash", { operator_id: s.operator.id, amount: "1000.00" })).status).toBe(403);
    const twice = await Promise.all([take("1000.00"), take("1000.00")]);
    expect(twice.map((r) => r.code ?? r.status).sort()).toEqual([201, "NO_CASH"]);
    expect(await get(s.manager, "/cash")).toMatchObject({ items: [], handovers: [{ operator: "OPERATOR", amount: "1000.00", received_by: "MANAGER" }] });
  });
});

