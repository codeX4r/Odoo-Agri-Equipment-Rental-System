import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import { sendWaiting } from "../src/lib/outbox.js";
import { isPushService } from "../src/lib/push.js";
import { prepareReminders } from "../src/lib/reminders.js";
import { sign } from "../src/lib/signature.js";
import { audioType } from "../src/lib/storage.js";
import { base, Client, signedIn, startServer } from "./helpers.js";

const bucket = vi.hoisted(() => new Map<string, Buffer>()); // stands in for Cloudflare R2
vi.mock("../src/lib/storage.js", async (original) => ({
  ...(await original<typeof import("../src/lib/storage.js")>()),
  saveAudio: async (bytes: Uint8Array) => (bucket.set("voice/1", Buffer.from(bytes)), "voice/1"),
  readFile: async (key: string) => bucket.get(key),
}));

beforeEach(() => db.$executeRaw`TRUNCATE users, farmers, districts, equipment, requests, booking_groups, invoices, service_plans, tools, villages, village_drives RESTART IDENTITY CASCADE`);
startServer();

const API = "/api/v1";
const day = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const at = (ahead: number, time: string) => `${day(ahead)}T${time}:00+05:30`;
const post = (c: Client, path: string, body: unknown = {}, version?: number) => c.call("POST", API + path, body, { "Idempotency-Key": randomUUID(), ...(version && { "If-Match": `"${version}"` }) });
const get = async (c: Client, path: string) => (await c.call("GET", API + path)).body;

let phones = 9200000000;
async function setup() {
  const [owner, manager, operator] = [await signedIn("OWNER", "o@x.example"), await signedIn("MANAGER", "m@x.example"), await signedIn("OPERATOR", "p@x.example")];
  const district = await db.district.create({ data: { state: "Madhya Pradesh", name: "Indore", acresPerBigha: 0.625 } });
  for (const [code, kind] of [["T-01", "tractor"], ["T-02", "tractor"], ["SD-1", "seed_drill"]]) {
    await post(owner, "/equipment", { code, kind, ...(kind === "tractor" && { meter_hours: "100", next_service_hours: "250" }) });
  }
  const farmer = async (name: string, village = "Sanwer") => {
    const f = (await post(manager, "/farmers", { name, phone: String(++phones), village, district_id: district.id })).body;
    return { ...f, field_id: (await post(manager, `/farmers/${f.id}/fields`, { crop: "Wheat", input_area: "3", unit: "acre" })).body.id as number };
  };
  const book = async (field_id: number, extra = {}) => (await post(manager, "/bookings", { field_id, service: "seed_drill", requested_date: day(1), ...extra })).body;
  const options = (id: number, from: string, until: string, ahead = 1) => get(manager, `/bookings/${id}/options?start_at=${encodeURIComponent(at(ahead, from))}&end_at=${encodeURIComponent(at(ahead, until))}`);
  const plan = async (id: number, from = "06:00", until = "09:00", ahead = 1, names = ["T-01", "SD-1", "OPERATOR"]) => {
    const { resources } = await options(id, from, until, ahead);
    const resource_ids = resources.filter((r: { name: string }) => names.includes(r.name)).map((r: { id: number }) => r.id);
    return post(manager, `/bookings/${id}/schedule`, { start_at: at(ahead, from), end_at: at(ahead, until), resource_ids, early_reason: "Test" });
  };
  /** Work that is running, with a photo saved. */
  const running = async (extra = {}, meter_start = "100") => {
    const f = await farmer("Ramesh");
    const account = await db.user.create({ data: { name: "Ramesh", role: "FARMER", email: `${randomUUID()}@x.example`, passwordHash: "unused" } });
    await db.farmer.update({ where: { id: f.id }, data: { userId: account.id } }); // so the work waits for approval
    const b = await book(f.field_id, extra);
    expect((await plan(b.id, "06:00", "09:00", 1, ["T-01", "OPERATOR", ...("service" in extra ? [] : ["SD-1"])])).status).toBe(200);
    const job = (await post(operator, `/bookings/${b.id}/jobs`, { meter_start })).body;
    const photo = await db.jobPhoto.create({ data: { jobId: job.id, filename: "f.jpg", contentType: "image/jpeg", storageKey: randomUUID(), uploadedById: operator.id } });
    const finish = (body: object) => post(operator, `/jobs/${job.id}/finish`, { meter_end: "103", idle_hours: "0", actual_acres: "3", photo_id: photo.id, ...body }, 1);
    return { farmer: f, booking: b, job, finish };
  };
  return { owner, manager, operator, farmer, book, options, plan, running, district };
}
const free = (options: { resources: { name: string; reason: string | null }[] }, name: string) => options.resources.find((r) => r.name === name)!.reason;

describe("work that stands still", () => {
  test("rain: the operator pauses, reports the lost hours and goes on without the manager", async () => {
    const s = await setup();
    const w = await s.running({ service: "rotavator" });
    const other = await signedIn("OPERATOR", "other@x.example");
    const act = (action: string, body: object, version: number, who = s.operator) => post(who, `/jobs/${w.job.id}/${action}`, body, version);
    expect((await act("resume", { hours: "1" }, 1)).code).toBe("NOT_PAUSED");
    expect((await act("pause", { reason: "other" }, 1)).status).toBe(422); // what happened?
    expect((await act("pause", { reason: "breakdown" }, 1)).status).toBe(422); // that goes to the manager
    expect((await act("pause", { reason: "rain" }, 1, other)).status).toBe(404);
    expect((await act("pause", { reason: "rain" }, 1)).body).toMatchObject({ status: "running", version: 2, pauses: [{ reason: "rain", ended_at: null, hours: null }] });
    expect((await act("pause", { reason: "fuel" }, 2)).code).toBe("ALREADY_PAUSED");
    expect((await act("resume", { hours: "0" }, 2)).status).toBe(422);
    expect((await act("resume", { hours: "25" }, 2)).code).toBe("PAUSE_TOO_LONG");
    expect((await act("resume", { hours: "1.5" }, 2)).body).toMatchObject({ version: 3, pauses: [{ hours: "1.50", ended_at: expect.any(String) }] });
    await act("pause", { reason: "wet_field" }, 3);
    expect((await act("resume", { hours: "23" }, 4)).code).toBe("PAUSE_TOO_LONG"); // together with the first
    expect((await act("resume", { hours: "1" }, 4)).status).toBe(200);
    expect((await get(s.manager, `/bookings/${w.booking.id}`)).job.pauses).toHaveLength(2);
    const photo = await db.jobPhoto.findFirstOrThrow({ where: { jobId: w.job.id } });
    // The engine was off, so the meter never counted the rain and nothing is taken off twice.
    const done = await act("finish", { meter_end: "103", idle_hours: "0", actual_acres: "3", photo_id: photo.id }, 5);
    expect(done.body).toMatchObject({ idle_hours: "0.00", billing: { quantity: "3.00" } });
    expect((await act("pause", { reason: "rain" }, 6)).code).toBe("WRONG_STATUS");
  });

  test("a breakdown: the work waits for the repair, or for another machine", async () => {
    const s = await setup();
    const mechanic = await signedIn("MECHANIC", "c@x.example");
    const w = await s.running();
    const resume = (version: number) => post(s.operator, `/jobs/${w.job.id}/resume`, { hours: "3" }, version);
    await post(s.operator, `/jobs/${w.job.id}/pause`, { reason: "rain" }, 1);
    const { ticket_id } = (await post(s.operator, "/breakdowns", { booking_id: w.booking.id, issue: "Belt snapped" })).body;
    const work = await get(s.operator, `/bookings/${w.booking.id}/work`);
    expect(work).toMatchObject({ broken: true, job: { status: "running", version: 3, pauses: [{ reason: "rain", hours: "0.00" }, { reason: "breakdown", note: "Belt snapped", ended_at: null }] } });
    expect((await resume(3)).code).toBe("MACHINE_BROKEN");
    await post(s.manager, `/repairs/${ticket_id}/assign`, { mechanic_id: mechanic.id });
    await post(mechanic, `/mechanic/tickets/${ticket_id}/status`, { status: "in_repair" });
    expect((await resume(3)).code).toBe("MACHINE_BROKEN");
    await post(mechanic, `/mechanic/tickets/${ticket_id}/status`, { status: "fixed", work_done: "New belt", hours_spent: "1" });
    expect((await get(s.operator, `/bookings/${w.booking.id}/work`)).broken).toBe(false);
    expect((await resume(3)).status).toBe(200);

    // Broken again. This time another tractor comes, and the first one stays broken.
    await post(s.operator, "/breakdowns", { booking_id: w.booking.id, issue: "Clutch" });
    const { resources } = await s.options(w.booking.id, "06:00", "09:00");
    const swap = { resource_id: resources.find((r: { name: string }) => r.name === "T-02").id, old_meter_end: "101", new_meter_start: "100", until: new Date(Date.now() + 3 * 3_600_000).toISOString() };
    expect((await post(s.manager, `/bookings/${w.booking.id}/swap`, swap)).status).toBe(200);
    expect((await resume(6)).body).toMatchObject({ pauses: [{}, {}, { reason: "breakdown", hours: "3.00" }] });
  });

  test("finishing or stopping paused work ends the pause by the clock", async () => {
    const s = await setup();
    const w = await s.running();
    await post(s.operator, `/jobs/${w.job.id}/pause`, { reason: "rain" }, 1);
    expect((await post(s.operator, `/jobs/${w.job.id}/stop`, { meter_end: "101", reason: "Rain all day" }, 2)).body).toMatchObject({ status: "stopped", pauses: [{ hours: "0.00" }] });
  });
});

describe("work that cannot go on", () => {
  test("stopped before anything was done: the place, the machine and the operator's pay are kept", async () => {
    const s = await setup();
    const w = await s.running();
    expect((await post(s.manager, `/bookings/${w.booking.id}/cancel`, { reason: "Rain" })).code).toBe("WRONG_STATUS");
    const later = await s.book((await s.farmer("Later")).field_id);
    const stopped = await post(s.operator, `/jobs/${w.job.id}/stop`, { meter_end: "101", reason: "Rain, stuck in the mud" }, 1);
    expect(stopped.body).toMatchObject({ status: "stopped", actual_acres: "0.00", billing: { amount: "0.00" } });
    expect((await post(s.operator, `/jobs/${w.job.id}/stop`, { meter_end: "101", reason: "Again" }, 2)).code).toBe("WRONG_STATUS");
    const [again, second] = (await get(s.manager, "/bookings?status=queued")).items;
    expect(again).toMatchObject({ continues_id: w.booking.id, received_at: w.booking.received_at, rate: "900.00", wait_reason: "Rain, stuck in the mud" });
    expect(second.id).toBe(later.id); // the one who asked later still comes later
    expect((await get(s.owner, "/pay")).items[0]).toMatchObject({ jobs: 1, hours: "1.00" });
    expect((await s.plan(again.id, "10:00", "12:00")).status).toBe(200); // the same machine and operator
    expect((await post(s.operator, `/bookings/${again.id}/jobs`, { meter_start: "101" })).status).toBe(201);
    expect(await get(s.owner, `/reports/money?from=${day(0)}`)).toMatchObject({ jobs: 0, income: "0.00", hours: "1.00" });
    expect((await get(s.manager, "/jobs")).counts).toMatchObject({ stopped: 1, running: 1 });
  });

  test("a part is done, and the rest keeps its place with its own size", async () => {
    const s = await setup();
    const w = await s.running();
    expect((await w.finish({ rest_later: true })).code).toBe("NOTHING_LEFT");
    expect((await w.finish({ actual_acres: "1.25", rest_later: true, note: "Belt snapped" })).status).toBe(200);
    const [rest] = (await get(s.manager, "/bookings?status=queued")).items;
    expect(rest).toMatchObject({ field: { area_acres: "1.75" }, received_at: w.booking.received_at, wait_reason: "Belt snapped" });
    expect((await post(s.manager, `/bookings/${w.booking.id}/continue`, { acres: "1", reason: "Twice" })).code).toBe("ALREADY_CONTINUED");
    expect((await get(s.manager, `/bookings/${w.booking.id}`)).continued_by).toBe(rest.id);
  });

  test("the office books the rest when the operator forgot", async () => {
    const s = await setup();
    const w = await s.running();
    expect((await post(s.manager, `/bookings/${w.booking.id}/continue`, { acres: "1", reason: "Rest" })).code).toBe("WRONG_STATUS");
    await w.finish({ actual_acres: "2" });
    expect((await post(s.manager, `/bookings/${w.booking.id}/continue`, { acres: "1", reason: "Rest" })).body).toMatchObject({ field: { area_acres: "1.00" }, queue_place: 1 });
  });
});

describe("numbers typed in wrong", () => {
  test("a big jump and too many acres need a second look", async () => {
    const s = await setup();
    const b = await s.book((await s.farmer("A")).field_id);
    await s.plan(b.id);
    expect((await post(s.operator, `/bookings/${b.id}/jobs`, { meter_start: "1000" })).code).toBe("METER_JUMP");
    expect((await post(s.operator, `/bookings/${b.id}/jobs`, { meter_start: "1000", checked: true })).status).toBe(201);
    const w = await (await setupAgain(s)).finish({ actual_acres: "30" });
    expect(w).toMatchObject({ status: 422, code: "TOO_MANY_ACRES" });
  });
  /** A second job on the other tractor, with its own operator. */
  async function setupAgain(s: Awaited<ReturnType<typeof setup>>) {
    const other = await signedIn("OPERATOR", "q@x.example");
    await db.user.update({ where: { id: other.id }, data: { name: "SECOND" } });
    const b = await s.book((await s.farmer("B")).field_id, { service: "rotavator" });
    expect((await s.plan(b.id, "06:00", "09:00", 1, ["T-02", "SECOND"])).status).toBe(200);
    const job = (await post(other, `/bookings/${b.id}/jobs`, { meter_start: "100" })).body;
    const photo = await db.jobPhoto.create({ data: { jobId: job.id, filename: "f.jpg", contentType: "image/jpeg", storageKey: randomUUID(), uploadedById: other.id } });
    return { finish: (body: object) => post(other, `/jobs/${job.id}/finish`, { meter_end: "101", idle_hours: "0", photo_id: photo.id, ...body }, 1) };
  }

  async function approveAsFarmer(farmerId: number, jobId: number) {
    const account = await signedIn("FARMER", `f-${farmerId}-${randomUUID()}@x.example`);
    await db.farmer.update({ where: { id: farmerId }, data: { userId: account.id } });
    return post(account, `/jobs/${jobId}/approve`, { farmer_confirmed: true }, 2);
  }

  test("a wrong reading is corrected on the job, the machine, the service plan and the pay", async () => {
    const s = await setup();
    const w = await s.running({}, "118"); // 108 was meant
    await w.finish({ meter_end: "140" });
    await approveAsFarmer(w.farmer.id, w.job.id);
    expect((await post(s.operator, `/jobs/${w.job.id}/correct-meter`, { meter_start: "108", meter_end: "110", reason: "x" }, 4)).status).toBe(403);
    expect((await post(s.manager, `/jobs/${w.job.id}/correct-meter`, { meter_start: "108", meter_end: "107", reason: "x" }, 4)).code).toBe("METER_TOO_LOW");
    expect((await post(s.manager, `/jobs/${w.job.id}/correct-meter`, { meter_start: "108", meter_end: "110", reason: "Read again" }, 4)).body).toMatchObject({ meter_end: "110.00", status: "invoiced", farmer_confirmed: true }); // billed by the acre
    expect((await get(s.manager, "/equipment")).items.find((m: { code: string }) => m.code === "T-01").meter_hours).toBe("110.00");
    expect((await db.servicePlan.findUniqueOrThrow({ where: { machine_code: "T-01" } })).meter_hours.toString()).toBe("110");
    expect((await get(s.owner, "/pay")).items[0]).toMatchObject({ hours: "2.00", amount: "240.00" });
    await post(s.owner, "/pay", { operator_id: s.operator.id, amount: "240.00" });
    expect((await post(s.manager, `/jobs/${w.job.id}/correct-meter`, { meter_start: "108", meter_end: "109", reason: "x" }, 5)).code).toBe("ALREADY_PAID_OUT");
  });

  test("work paid by the hour needs a new yes, and a billed one its bill cancelled", async () => {
    const s = await setup();
    const w = await s.running({ service: "rotavator" });
    await w.finish({});
    const approved = (await approveAsFarmer(w.farmer.id, w.job.id)).body;
    expect((await post(s.manager, `/jobs/${w.job.id}/correct-meter`, { meter_start: "100", meter_end: "101", reason: "x" }, 4)).code).toBe("WRONG_STATUS");
    await post(s.manager, `/invoices/${approved.invoice_id}/cancel`, { reason: "Wrong meter" });
    expect((await post(s.manager, `/jobs/${w.job.id}/correct-meter`, { meter_start: "100", meter_end: "102", reason: "Read again" }, 5)).body).toMatchObject({ farmer_confirmed: false, approval_basis: "dispute_resolution", billing: { amount: "2000.00" } });
    await post(s.manager, "/invoices", { job_ids: [w.job.id] });
    expect((await post(s.manager, `/jobs/${w.job.id}/correct-meter`, { meter_start: "100", meter_end: "101", reason: "x" }, 7)).code).toBe("WRONG_STATUS");
  });

  test("the owner corrects the meter of a machine that is not working", async () => {
    const s = await setup();
    const machine = (await get(s.owner, "/equipment")).items.find((m: { code: string }) => m.code === "T-01");
    expect((await post(s.owner, `/equipment/${machine.id}/meter`, { meter_hours: "90", reason: "New meter" })).body.meter_hours).toBe("90.00");
    expect((await post(s.manager, `/equipment/${machine.id}/meter`, { meter_hours: "80", reason: "x" })).status).toBe(403);
    await s.running();
    expect((await post(s.owner, `/equipment/${machine.id}/meter`, { meter_hours: "80", reason: "x" })).code).toBe("MACHINE_IN_USE");
  });
});

describe("time and travel", () => {
  test("finishing early frees the machine for the same morning", async () => {
    const s = await setup();
    const w = await s.running();
    const next = await s.book((await s.farmer("Next", "Palia")).field_id);
    expect(free(await s.options(next.id, "07:00", "08:00"), "T-01")).toBe("booked");
    await w.finish({});
    expect(free(await s.options(next.id, "07:00", "08:00"), "T-01")).toBeNull();
    expect((await s.plan(next.id, "07:00", "08:00")).status).toBe(200);
  });

  test("the drive depends on the two villages, and moving one job gives the other its drive back", async () => {
    const s = await setup();
    const [a, b, c] = [await s.book((await s.farmer("A")).field_id), await s.book((await s.farmer("B", "sanwer ")).field_id), await s.book((await s.farmer("C", "Palia")).field_id)];
    expect((await s.plan(a.id, "06:00", "08:00")).status).toBe(200);
    expect((await s.plan(b.id, "08:00", "10:00")).body).toMatchObject({ leave_at: new Date(at(1, "08:00")).toISOString(), back_at: new Date(at(1, "10:30")).toISOString() });
    expect(free(await s.options(c.id, "10:20", "12:00"), "T-01")).toBe("booked"); // 60 minutes through the yard
    expect((await s.manager.call("PUT", `${API}/villages/drive`, { from: "Palia", to: "Sanwer", minutes: 20 })).status).toBe(200);
    expect((await s.plan(c.id, "10:20", "12:00")).status).toBe(200);
    expect((await get(s.manager, `/bookings/${b.id}`)).booking.back_at).toBe(new Date(at(1, "10:00")).toISOString());

    await post(s.manager, "/bookings/requeue", { booking_ids: [b.id], reason: "Rain" });
    expect((await get(s.manager, `/bookings/${a.id}`)).booking.back_at).toBe(new Date(at(1, "08:30")).toISOString());
    expect((await get(s.manager, `/bookings/${c.id}`)).booking.leave_at).toBe(new Date(at(1, "09:50")).toISOString());
    // Moving a job next to itself, and one that would need two places at once.
    expect((await s.plan(a.id, "06:30", "08:30")).status).toBe(200);
    expect((await s.plan(b.id, "09:00", "11:00")).code).toBe("RESOURCE_BUSY");
    expect((await s.manager.call("PUT", `${API}/villages/drive`, { from: "Palia", to: "palia", minutes: 5 })).code).toBe("SAME_VILLAGE");
  });

  test("the hours left until service are shown before a machine is given", async () => {
    const s = await setup();
    const b = await s.book((await s.farmer("A")).field_id);
    await db.servicePlan.update({ where: { machine_code: "T-01" }, data: { next_service_hours: 20 } });
    const { resources } = await s.options(b.id, "06:00", "08:00");
    expect(resources.find((r: { name: string }) => r.name === "T-01")).toMatchObject({ reason: null, service_hours_left: -80 });
  });
});

describe("people", () => {
  test("leave is taken back, all of it or from today", async () => {
    const s = await setup();
    const ask = async (from: number, to: number) => (await post(s.operator, "/leave", { from_date: day(from), to_date: day(to), reason: "Own field" })).body.id;
    const [now, later] = [await ask(0, 5), await ask(8, 9)];
    for (const id of [now, later]) await post(s.manager, `/leave/${id}/approve`);
    expect((await post(s.operator, `/leave/${later}/cancel`)).body.status).toBe("cancelled");
    await db.$executeRaw`UPDATE operator_leaves SET from_date = from_date - 2 WHERE id = ${now}`;
    expect((await post(s.manager, `/leave/${now}/cancel`)).body).toMatchObject({ status: "approved", to_date: day(-1) });
    expect((await post(s.manager, `/leave/${now}/cancel`)).code).toBe("WRONG_STATUS");
    expect(free(await s.options((await s.book((await s.farmer("A")).field_id)).id, "06:00", "08:00"), "OPERATOR")).toBeNull();
    expect((await post(await signedIn("OPERATOR", "z@x.example"), `/leave/${later}/cancel`)).status).toBe(404);
  });

  test("an operator is not stopped with work still on their name", async () => {
    const s = await setup();
    const b = await s.book((await s.farmer("A")).field_id);
    await s.plan(b.id);
    const stop = (extra = {}) => s.owner.call("PATCH", `${API}/users/${s.operator.id}`, { active: false, ...extra });
    expect((await stop()).body.error).toMatchObject({ code: "OPERATOR_BOOKED", booking_ids: [b.id] });
    expect((await s.owner.call("PATCH", `${API}/users/${s.operator.id}`, { role: "mechanic" })).code).toBe("OPERATOR_BOOKED");
    expect((await stop({ move_bookings: true })).body.active).toBe(false);
    expect((await get(s.manager, `/bookings/${b.id}`)).booking).toMatchObject({ status: "queued", wait_reason: "OPERATOR is not available" });
  });

  test("an old request or a full group gives nobody else an early place", async () => {
    const s = await setup();
    const [mine, other] = [await s.farmer("Mine"), await s.farmer("Other")];
    const { id } = (await post(s.manager, "/requests", { channel: "call", phone: mine.phone })).body;
    const more = (field_id: number) => post(s.manager, "/bookings", { field_id, service: "rotavator", requested_date: day(1), request_id: id });
    expect((await more(mine.field_id)).status).toBe(201);
    expect((await more(mine.field_id)).status).toBe(201); // the same person needs two machines
    expect((await more(other.field_id)).code).toBe("REQUEST_USED");
    const group = (await post(s.manager, "/groups", { name: "Two", contact_id: mine.id, families: 2, service: "seed_drill", agreed_rate: "850" })).body;
    for (const f of [mine, other]) await s.book(f.field_id, { group_id: group.id });
    expect((await post(s.manager, "/bookings", { field_id: other.field_id, service: "seed_drill", requested_date: day(1), group_id: group.id })).code).toBe("GROUP_FULL");
  });
});

test("one payment covers all bills of a farmer, the oldest first", async () => {
  const s = await setup();
  const f = await s.farmer("Ramesh");
  const due = async (amount: string, since: string) => (await post(s.manager, "/invoices/old-dues", { farmer_id: f.id, amount, since })).body.id as number;
  const [newer, older] = [await due("500", day(-2)), await due("300", day(-20))];
  const pay = (body: object) => post(s.manager, `/invoices/farmer/${f.id}/payments`, body);
  expect((await pay({ amount: "800.01", method: "cash" })).code).toBe("TOO_MUCH");
  expect((await pay({ amount: "400", method: "upi", reference: "u-1" })).body).toMatchObject({ balance: "400.00", bills: [{ invoice_id: older, amount: "300.00" }, { invoice_id: newer, amount: "100.00" }] });
  expect((await pay({ amount: "100", method: "upi", reference: "u-1" })).code).toBe("REFERENCE_USED");
  expect((await get(s.manager, "/invoices/summary")).owed).toBe("400.00");
});

describe("phone and messages", () => {
  const settings = { ...env };
  let service: Server | undefined;
  afterEach(() => {
    Object.assign(env, { TELEPHONY_SECRET: undefined, TELEPHONY_NUMBER: undefined, MESSAGE_URL: undefined, MESSAGE_SECRET: undefined, ...settings });
    service?.close();
  });

  test("a signed missed call makes one request, however often it is sent", async () => {
    const manager = await signedIn("MANAGER", "m@x.example");
    const send = (event: object, { secret = "a-long-test-secret", age = 0 } = {}) => {
      const body = JSON.stringify({ provider_event_id: "e-1", business_number: "9000000000", caller_number: "+91 98765 43210", occurred_at: new Date().toISOString(), ...event });
      const time = String(Math.floor(Date.now() / 1000) - age);
      return fetch(`${base}${API}/integrations/telephony/missed-calls`, { method: "POST", body, headers: { "Content-Type": "application/json", "X-Timestamp": time, "X-Signature": sign(secret, time, body) } }).then((r) => r.status);
    };
    expect(await send({})).toBe(503);
    Object.assign(env, { TELEPHONY_SECRET: "a-long-test-secret", TELEPHONY_NUMBER: "9000000000" });
    expect(await Promise.all([send({}), send({})]).then((x) => x.sort())).toEqual([200, 201]);
    expect(await send({}, { secret: "another-long-secret" })).toBe(401);
    expect(await send({}, { age: 600 })).toBe(401);
    expect(await send({ business_number: "9111111111" })).toBe(403);
    expect(await send({ caller_number: "9876543211" })).toBe(409);
    expect(await send({ provider_event_id: "e-2", caller_number: "123" })).toBe(422);
    expect((await get(manager, "/requests")).items).toEqual([expect.objectContaining({ channel: "missed_call", phone: "9876543210" })]);
  });

  test("waiting messages go out once in Hindi, and stay in the list when the service fails", async () => {
    const s = await setup();
    const got: { body: string; signed: boolean }[] = [];
    let status = 500;
    service = createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d)).on("end", () => {
        got.push({ body, signed: req.headers["x-signature"] === sign("a-long-test-secret", String(req.headers["x-timestamp"]), body) });
        res.writeHead(status).end();
      });
    });
    await new Promise<void>((done) => service!.listen(0, "127.0.0.1", done));
    const f = await s.farmer("Ramesh");
    await s.book(f.field_id);
    expect(await sendWaiting()).toBe(0); // not connected
    Object.assign(env, { MESSAGE_URL: `http://127.0.0.1:${(service.address() as AddressInfo).port}/`, MESSAGE_SECRET: "a-long-test-secret" });
    expect(await sendWaiting()).toBe(0); // the booking is only seconds old
    await db.$executeRaw`UPDATE notices SET created_at = created_at - interval '5 minutes'`;
    expect(await sendWaiting()).toBe(0);
    expect((await get(s.manager, "/messages")).items[0]).toMatchObject({ attempts: 1, sent_at: null });
    status = 202;
    expect(await sendWaiting()).toBe(0); // waits before it tries again
    await db.$executeRaw`UPDATE notices SET tried_at = tried_at - interval '1 hour'`;
    expect((await Promise.all([sendWaiting(), sendWaiting()])).reduce((a, b) => a + b)).toBe(1);
    expect(got).toHaveLength(2);
    expect(got[1]!.signed).toBe(true);
    expect(JSON.parse(got[1]!.body)).toMatchObject({ id: "notice-1", to: `+91${f.phone}`, text: expect.stringContaining("सीड ड्रिल के लिए कतार में आपका नंबर 1 है") });
    expect((await get(s.manager, "/messages?status=sent")).items[0]).toMatchObject({ sent_by: null, text: expect.stringContaining("नमस्ते Ramesh जी") });
  });

  test("reminders prepare themselves for bills older than a week", async () => {
    const s = await setup();
    const f = await s.farmer("Ramesh");
    for (const since of [day(-10), day(-1)]) await post(s.manager, "/invoices/old-dues", { farmer_id: f.id, amount: "500", since });
    const both = await Promise.all([1, 2].map(() => db.$transaction((tx) => prepareReminders(tx, true))));
    expect(both.sort()).toEqual([0, 1]);
    expect((await post(s.manager, "/messages/reminders")).body.created).toBe(1); // the button also takes the new one
  });

  test("a voice note is kept with its request", async () => {
    const [manager, operator] = [await signedIn("MANAGER", "m@x.example"), await signedIn("OPERATOR", "p@x.example")];
    const { id } = (await post(manager, "/requests", { channel: "whatsapp", phone: "9876543210" })).body;
    const note = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(20)]);
    expect((await post(manager, `/requests/${id}/voice`, { content_base64: Buffer.from("<html>").toString("base64") })).code).toBe("BAD_VOICE");
    expect((await post(operator, `/requests/${id}/voice`, { content_base64: note.toString("base64") })).status).toBe(403);
    expect((await post(manager, `/requests/${id}/voice`, { content_base64: note.toString("base64") })).status).toBe(201);
    expect((await get(manager, `/requests/${id}`)).has_voice).toBe(true);
    expect(audioType(note)?.mime).toBe("audio/ogg");
  });

  test("alerts only go to the delivery services of browsers", async () => {
    for (const good of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x"]) expect(isPushService(good)).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com:8443/x", "x"]) expect(isPushService(bad)).toBe(false);
    const mechanic = await signedIn("MECHANIC", "w@x.example");
    expect((await mechanic.call("GET", `${API}/push`)).body).toEqual({ key: null });
  });
});
