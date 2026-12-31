import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Response as ExpressResponse } from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { app } from "../src/app.js";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import type { Role } from "../src/generated/prisma/client.js";
import { ApiError } from "../src/lib/errors.js";
import { startSession } from "../src/lib/session.js";

const bucket = vi.hoisted(() => new Map<string, Buffer>()); // stands in for Cloudflare R2
vi.mock("../src/lib/storage.js", async (original) => ({
  ...(await original<typeof import("../src/lib/storage.js")>()),
  saveImage: async (_folder: string, bytes: Uint8Array) => {
    const key = `jobs/${bucket.size + 1}`;
    bucket.set(key, Buffer.from(bytes));
    return key;
  },
  readImage: async (key: string) => bucket.get(key),
}));

let server: Server;
let base: string;
let count = 0; // for unique emails, phones, codes and keys

beforeAll(async () => {
  expect(env.DATABASE_URL).toContain("127.0.0.1"); // never the real database
  await new Promise<void>((done) => (server = app.listen(0, "127.0.0.1", () => done())));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});
afterAll(() => new Promise((done) => server.close(done)));
beforeEach(() => db.$executeRaw`TRUNCATE users, farmers, districts, equipment RESTART IDENTITY CASCADE`);

class Client {
  constructor(public id: number, private cookie: string, private csrf: string) {}
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json", Cookie: this.cookie, "X-CSRF-Token": this.csrf,
        ...(method === "POST" && { "Idempotency-Key": `key-${++count}` }), ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json() as any;
    return { status: res.status, body: json, code: json?.error?.code as string | undefined };
  }
  get = (path: string) => this.call("GET", path);
  post = (path: string, body: unknown, version?: number, headers = {}) =>
    this.call("POST", path, body, { ...(version && { "If-Match": `"${version}"` }), ...headers });
  raw = (path: string) => fetch(base + path, { headers: { Cookie: this.cookie } });
}
/** Signs in without the login route, which needs Redis. */
async function signedIn(role: Role, extra = {}) {
  const user = await db.user.create({
    data: { name: role, role, email: `u${++count}@x.example`, passwordHash: "unused", mustChangePassword: false, ...extra },
  });
  let cookie = "";
  const csrf = await startSession({ cookie: (name: string, value: string) => (cookie = `${name}=${value}`) } as unknown as ExpressResponse, user.id);
  return new Client(user.id, cookie, csrf);
}

const operatorResource = (id: number) =>
  db.resource.upsert({ where: { operatorId: id }, update: {}, create: { kind: "OPERATOR", operatorId: id } });
const tractor = (meterHours = "3105.0") =>
  db.resource.create({ data: { kind: "TRACTOR", equipment: { create: { code: `T-${++count}`, meterHours } } } });

/** What dispatch creates: a scheduled booking with its resources reserved. */
async function booking(operatorId: number, options: { service?: "SEED_DRILL" | "ROTAVATOR"; day?: string; machineId?: number } = {}) {
  const { service = "SEED_DRILL", day = "2027-06-15" } = options;
  // A later booking for the same operator and day starts 4 hours after the one before, because slots cannot overlap.
  const start = new Date(`${day}T05:30:00+05:30`);
  const earlier = await db.slot.count({ where: { active: true, resource: { operatorId }, busyFrom: { gte: start, lt: new Date(start.getTime() + 18 * 3_600_000) } } });
  const at = (time: string) => new Date(new Date(`${day}T${time}:00+05:30`).getTime() + earlier * 4 * 3_600_000);
  const resources = [options.machineId ?? (await tractor()).id, (await operatorResource(operatorId)).id];
  return db.booking.create({
    data: {
      service, basis: service === "ROTAVATOR" ? "HOUR" : "ACRE", rate: service === "ROTAVATOR" ? 1000 : 900,
      status: "SCHEDULED", requestedDate: new Date(day), receivedAt: new Date("2027-06-10T09:05:00+05:30"),
      startAt: at("06:00"), endAt: at("09:00"),
      field: {
        create: {
          crop: "Soybean", inputArea: 4.8, unit: "BIGHA", acresPerUnit: 0.625, areaAcres: 3,
          farmer: { create: { name: "Demo Farmer", phone: String(9000000000 + ++count), village: "Sanwer",
            district: { connectOrCreate: {
              where: { state_name: { state: "Madhya Pradesh", name: "Indore" } },
              create: { state: "Madhya Pradesh", name: "Indore", acresPerBigha: 0.625 },
            } },
          } },
        },
      },
      slots: { create: resources.map((resourceId) => ({ resourceId, busyFrom: at("05:30"), busyUntil: at("09:30") })) },
    },
  });
}
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("field")]);
const photo = { filename: "field.jpg", content_base64: JPEG.toString("base64") };

/** Starts the work and uploads a photo. The job is then at version 2. */
async function started(c: Client, bookingId: number, meter_start = "3105.0") {
  const job = await c.post(`/bookings/${bookingId}/jobs`, { meter_start });
  expect(job.status).toBe(201);
  const uploaded = await c.post(`/jobs/${job.body.id}/photos`, photo, 1);
  expect(uploaded).toMatchObject({ status: 201, body: { job_id: job.body.id, content_type: "image/jpeg", version: 2 } });
  return { path: `/jobs/${job.body.id}`, photo_id: uploaded.body.id as number };
}
const done = (photo_id: number, extra = {}) => ({ meter_end: "3107.8", idle_hours: "0", actual_acres: "3.00", photo_id, ...extra });

async function finished(c: Client, bookingId: number, extra = {}) {
  const job = await started(c, bookingId);
  expect((await c.post(`${job.path}/finish`, done(job.photo_id, extra), 2)).status).toBe(200);
  return job;
}

describe("seeing work", () => {
  test("an operator sees only their own bookings, whatever filters they send", async () => {
    const [op, other, manager] = [await signedIn("OPERATOR"), await signedIn("OPERATOR"), await signedIn("MANAGER")];
    const [mine, theirs] = [await booking(op.id), await booking(other.id)];
    for (const query of ["", "?date=2027-06-15", "?status=scheduled"]) {
      expect((await op.get(`/bookings${query}`)).body.items.map((b: any) => b.id)).toEqual([mine.id]);
    }
    expect((await op.get(`/bookings?operator_id=${other.id}`)).body.items).toEqual([]);
    expect((await op.get(`/bookings/${theirs.id}/work`)).code).toBe("NOT_FOUND");
    expect((await op.post(`/bookings/${theirs.id}/jobs`, { meter_start: "3105" })).code).toBe("NOT_FOUND");
    expect((await manager.get("/bookings")).body.items).toHaveLength(2);
    expect((await manager.get(`/bookings?operator_id=${other.id}`)).body.items.map((b: any) => b.id)).toEqual([theirs.id]);
  });

  test("the work details hold what the phone needs", async () => {
    const op = await signedIn("OPERATOR");
    const b = await booking(op.id);
    expect((await op.get(`/bookings/${b.id}/work`)).body).toMatchObject({
      booking: {
        id: b.id, status: "scheduled", service: "seed_drill", leave_at: "2027-06-15T00:00:00.000Z", start_at: "2027-06-15T00:30:00.000Z",
        rate: "900.00", basis: "acre", farmer: { name: "Demo Farmer", village: "Sanwer" }, field: { area_acres: "3.00" },
        meter: { last_reading: "3105.00" },
      },
      job: null,
    });
  });

  test("filters by the day in India and pages in queue order", async () => {
    const op = await signedIn("OPERATOR");
    const ids = [];
    for (const day of ["2027-06-15", "2027-06-15", "2027-06-16"]) ids.push((await booking(op.id, { day })).id);
    expect((await op.get("/bookings?date=2027-06-16")).body.items.map((b: any) => b.id)).toEqual([ids[2]]);
    const first = (await op.get("/bookings?limit=2")).body;
    expect([first.items.map((b: any) => b.id), first.next_cursor]).toEqual([ids.slice(0, 2), ids[1]]);
    const second = (await op.get(`/bookings?limit=2&cursor=${first.next_cursor}`)).body;
    expect([second.items.map((b: any) => b.id), second.next_cursor]).toEqual([[ids[2]], null]);
    for (const bad of ["date=2027-02-30", "limit=0", "status=x"]) expect((await op.get(`/bookings?${bad}`)).code).toBe("INVALID_INPUT");
  });

  test("other roles, temporary passwords and missing CSRF tokens are refused", async () => {
    for (const role of ["MECHANIC", "FARMER"] as const) {
      const c = await signedIn(role);
      // A farmer can answer for their own work and see its photo. rental.test.ts checks that nobody else's is reachable.
      const own = role === "FARMER" ? ["/jobs/1/photos/1", "/jobs/1/approve", "/jobs/1/dispute"] : [];
      const refused = (paths: string[]) => paths.filter((path) => !own.includes(path));
      for (const path of refused(["/bookings", "/bookings/1/work", "/leave", "/jobs/1/photos/1"])) expect((await c.get(path)).code).toBe("NOT_ALLOWED");
      for (const path of refused(["/bookings/1/jobs", "/jobs/1/photos", "/jobs/1/finish", "/jobs/1/approve", "/jobs/1/dispute", "/leave"])) {
        expect((await c.post(path, {})).code).toBe("NOT_ALLOWED");
      }
    }
    expect((await (await signedIn("OPERATOR", { mustChangePassword: true })).get("/bookings")).code).toBe("PASSWORD_CHANGE_REQUIRED");
    expect((await (await signedIn("OPERATOR")).post("/jobs/1/photos", photo, 1, { "X-CSRF-Token": "x" })).code).toBe("BAD_CSRF_TOKEN");
    expect((await new Client(0, "", "").get("/bookings")).status).toBe(401);
  });
});

/** Signs in a farmer linked to the farmer record of a booking. */
async function farmerOf(bookingId: number) {
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { field: true } });
  const farmer = await signedIn("FARMER");
  await db.farmer.update({ where: { id: b.field.farmerId }, data: { userId: farmer.id } });
  return farmer;
}

describe("doing the work", () => {
  test("start, photo, finish and farmer-only approval lead to ₹2,700 billed for 3 acres", async () => {
    const [op, manager, owner] = [await signedIn("OPERATOR"), await signedIn("MANAGER"), await signedIn("OWNER")];
    const b = await booking(op.id);
    const farmer = await farmerOf(b.id);
    const job = await started(op, b.id);
    expect((await op.get(`/bookings/${b.id}/work`)).body).toMatchObject({ booking: { status: "in_progress" }, job: { status: "running", billing: null } });
    expect((await op.post(`${job.path}/finish`, done(job.photo_id, { note: "दो कतारें छूटीं" }), 2)).body).toMatchObject({
      status: "awaiting_approval", version: 3, note: "दो कतारें छूटीं", farmer_confirmed: false, approved_at: null,
      billing: { basis: "acre", quantity: "3.00", rate: "900.00", amount: "2700.00" },
    });
    expect((await op.get(`/bookings/${b.id}/work`)).body.booking.status).toBe("in_progress");
    for (const staff of [op, manager, owner]) {
      expect((await staff.post(`${job.path}/approve`, { farmer_confirmed: true }, 3)).code).toBe("NOT_ALLOWED");
      expect((await staff.post(`${job.path}/dispute`, { reason: "x" }, 3)).code).toBe("NOT_ALLOWED");
    }
    expect((await op.post(`${job.path}/collect`, { amount: "1000", method: "cash" })).code).toBe("WRONG_STATUS");
    expect((await farmer.post(`${job.path}/approve`, { farmer_confirmed: false }, 3)).code).toBe("INVALID_INPUT");
    expect((await farmer.post(`${job.path}/approve`, { farmer_confirmed: true }, 3)).body).toMatchObject({
      status: "invoiced", version: 5, approval_basis: "farmer", farmer_confirmed: true, approved_by: farmer.id, approved_at: expect.any(String), invoice_id: expect.any(Number),
    });
    const work = (await op.get(`/bookings/${b.id}/work`)).body;
    expect(work.booking).toMatchObject({ status: "completed", meter: { last_reading: "3107.80" } });
    expect(work.bill).toMatchObject({ total: "2700.00", paid: "0.00", balance: "2700.00" });
    expect((await op.post(`${job.path}/finish`, done(job.photo_id), 5)).code).toBe("WRONG_STATUS");
    expect((await farmer.post(`${job.path}/dispute`, { reason: "late" }, 5)).code).toBe("WRONG_STATUS");
  });

  test("hourly work bills 3 hours for 4 on the meter with 1 lost, and lost time needs a reason", async () => {
    const op = await signedIn("OPERATOR");
    const job = await started(op, (await booking(op.id, { service: "ROTAVATOR" })).id);
    const body = done(job.photo_id, { meter_end: "3109", idle_hours: "1" });
    expect((await op.post(`${job.path}/finish`, body, 2)).code).toBe("INVALID_INPUT");
    expect((await op.post(`${job.path}/finish`, { ...body, idle_reason: "Stuck in mud" }, 2)).body.billing).toEqual({
      basis: "hour", quantity: "3.00", rate: "1000.00", amount: "3000.00",
    });
  });

  test("refuses impossible readings and leaves the job unchanged", async () => {
    const op = await signedIn("OPERATOR");
    const [b, elsewhere] = [await booking(op.id), await booking(op.id)];
    expect(await op.post(`/bookings/${b.id}/jobs`, { meter_start: "3104.9" })).toMatchObject({
      status: 422, code: "METER_TOO_LOW", body: { error: { last_reading: "3105.00" } },
    });
    for (const meter_start of [3105, "-1", "1e4", "3105.123", ""]) {
      expect((await op.post(`/bookings/${b.id}/jobs`, { meter_start })).code).toBe("INVALID_INPUT");
    }
    const job = await started(op, b.id);
    const other = await started(op, elsewhere.id);
    const cases: [object, string][] = [
      [{ meter_end: "3104" }, "METER_TOO_LOW"], [{ meter_end: "3129.01" }, "TOO_MANY_HOURS"], [{ idle_hours: "2.81", idle_reason: "Rain" }, "IDLE_TOO_LONG"],
      [{ actual_acres: "0" }, "ACRES_REQUIRED"], [{ photo_id: other.photo_id }, "PHOTO_NOT_FOUND"], [{ photo_id: undefined }, "INVALID_INPUT"],
    ];
    for (const [change, code] of cases) expect((await op.post(`${job.path}/finish`, done(job.photo_id, change), 2)).code).toBe(code);
    expect((await op.get(`/bookings/${b.id}/work`)).body.job).toMatchObject({ status: "running", version: 2 });
    await db.job.update({ where: { bookingId: b.id }, data: { startedAt: new Date(Date.now() - 48 * 60 * 60 * 1000) } }); // work over two days
    expect((await op.post(`${job.path}/finish`, done(job.photo_id, { meter_end: "3135" }), 2)).status).toBe(200);
  });

  test("a machine runs one job at a time, and a booking has one job", async () => {
    const op = await signedIn("OPERATOR");
    const machineId = (await tractor()).id;
    const [a, b] = [await booking(op.id, { machineId }), await booking(op.id, { machineId })];
    const both = await Promise.all([a, b].map((x) => op.post(`/bookings/${x.id}/jobs`, { meter_start: "3105" })));
    expect(both.map((r) => r.code ?? r.status).sort()).toEqual([201, "MACHINE_IN_USE"]);
    const winner = both[0]!.status === 201 ? a : b;
    expect((await op.post(`/bookings/${winner.id}/jobs`, { meter_start: "3105" })).code).toBe("WRONG_STATUS");
  });

  test("photos must be real images of a sensible size, and only the job's people can open them", async () => {
    const [op, other] = [await signedIn("OPERATOR"), await signedIn("OPERATOR")];
    const job = await started(op, (await booking(op.id)).id);
    const send = (content: Buffer | string) =>
      op.post(`${job.path}/photos`, { filename: "a.jpg", content_base64: typeof content === "string" ? content : content.toString("base64") }, 2);
    expect((await send(Buffer.from("<script>"))).code).toBe("BAD_PHOTO");
    expect((await send(`${photo.content_base64}!!`)).code).toBe("BAD_PHOTO");
    expect((await send(Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]))).code).toBe("TOO_LARGE");
    expect((await send(Buffer.concat([JPEG, Buffer.alloc(6 * 1024 * 1024)]))).status).toBe(413);
    expect((await send(Buffer.concat([JPEG, Buffer.alloc(1024 * 1024)]))).status).toBe(201); // over the usual 100 KB
    const url = `${job.path}/photos/${job.photo_id}`;
    const image = await op.raw(url);
    expect([image.headers.get("content-type"), image.headers.get("cache-control")]).toEqual(["image/jpeg", "no-store"]);
    expect(Buffer.from(await image.arrayBuffer())).toEqual(JPEG);
    expect((await other.raw(url)).status).toBe(404);
  });

  test("a photo that storage refuses is not saved, and the same request works later", async () => {
    const op = await signedIn("OPERATOR");
    const { body: job } = await op.post(`/bookings/${(await booking(op.id)).id}/jobs`, { meter_start: "3105" });
    const upload = () => op.post(`/jobs/${job.id}/photos`, photo, 1, { "Idempotency-Key": "retry-1" });
    vi.spyOn(bucket, "set").mockImplementationOnce(() => { throw new ApiError(503, "STORAGE_UNAVAILABLE", "Down."); });
    expect(await upload()).toMatchObject({ status: 503, code: "STORAGE_UNAVAILABLE" });
    expect(await db.jobPhoto.count()).toBe(0);
    expect(await upload()).toMatchObject({ status: 201, body: { version: 2 } });
  });
});

describe("disputes", () => {
  test("only a manager or owner settles one, and it is never recorded as the farmer's consent", async () => {
    const [op, manager] = [await signedIn("OPERATOR"), await signedIn("MANAGER")];
    const b = await booking(op.id, { service: "ROTAVATOR" });
    const farmer = await farmerOf(b.id);
    const job = await finished(op, b.id, { meter_end: "3109" });
    expect((await manager.post(`${job.path}/resolve-dispute`, { idle_hours: "1", reason: "x" }, 3)).code).toBe("WRONG_STATUS");
    expect((await op.post(`${job.path}/dispute`, { reason: "Stuck for one hour" }, 3)).code).toBe("NOT_ALLOWED");
    expect((await farmer.post(`${job.path}/dispute`, { reason: "Stuck for one hour" }, 3)).body).toMatchObject({ status: "disputed", version: 4 });
    expect((await farmer.post(`${job.path}/approve`, { farmer_confirmed: true }, 4)).code).toBe("WRONG_STATUS");
    expect((await op.get(`/bookings/${b.id}/work`)).body.booking.status).toBe("in_progress");
    const settle = { idle_hours: "1", reason: "Farmer and operator agree" };
    expect((await op.post(`${job.path}/resolve-dispute`, settle, 4)).code).toBe("NOT_ALLOWED");
    expect((await manager.post(`${job.path}/resolve-dispute`, { ...settle, idle_hours: "5" }, 4)).code).toBe("IDLE_TOO_LONG");
    expect((await manager.post(`${job.path}/resolve-dispute`, settle, 4)).body).toMatchObject({
      status: "approved", approval_basis: "dispute_resolution", farmer_confirmed: false, approved_by: manager.id,
      idle_hours: "0.00", approved_idle_hours: "1.00", resolution_reason: settle.reason, billing: { quantity: "3.00", amount: "3000.00" },
    });
    expect((await op.get(`/bookings/${b.id}/work`)).body.booking.status).toBe("completed");
  });
});

describe("retries from a phone that was offline", () => {
  test("the same request returns the first answer, even sent twice at once or after the version moved on", async () => {
    const op = await signedIn("OPERATOR");
    const b = await booking(op.id);
    const key = { "Idempotency-Key": "start-1" };
    const start = () => op.post(`/bookings/${b.id}/jobs`, { meter_start: "3105" }, undefined, key);
    const [one, two] = await Promise.all([start(), start()]);
    expect([one.status, two.status]).toEqual([201, 201]);
    expect(two.body).toEqual(one.body);
    const upload = () => op.post(`/jobs/${one.body.id}/photos`, photo, 1, { "Idempotency-Key": "photo-1" });
    const first = await upload();
    const uploads = bucket.size;
    expect((await upload()).body).toEqual(first.body);
    expect(bucket.size).toBe(uploads); // the retry did not upload again
    expect((await start()).body).toEqual(one.body);
    expect([await db.job.count(), await db.jobPhoto.count()]).toEqual([1, 1]);
    expect((await op.post(`/bookings/${b.id}/jobs`, { meter_start: "3106" }, undefined, key)).code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  test("needs a key and the latest version", async () => {
    const op = await signedIn("OPERATOR");
    const b = await booking(op.id);
    expect((await op.post(`/bookings/${b.id}/jobs`, { meter_start: "3105" }, undefined, { "Idempotency-Key": "" })).code).toBe("IDEMPOTENCY_KEY_REQUIRED");
    const job = await started(op, b.id);
    expect((await op.post(`${job.path}/finish`, done(job.photo_id))).code).toBe("VERSION_REQUIRED");
    expect(await op.post(`${job.path}/finish`, done(job.photo_id), 1)).toMatchObject({ status: 409, code: "STALE_VERSION", body: { error: { version: 2 } } });
  });

  test("a failed attempt does not use up its key", async () => {
    const op = await signedIn("OPERATOR");
    const job = await started(op, (await booking(op.id)).id);
    const finish = (version: number) => op.post(`${job.path}/finish`, done(job.photo_id), version, { "Idempotency-Key": "finish-1" });
    expect((await finish(1)).code).toBe("STALE_VERSION");
    expect((await finish(2)).status).toBe(200);
  });

  test("reassigning the work ends the old operator's access, including to retries", async () => {
    const [op, next] = [await signedIn("OPERATOR"), await signedIn("OPERATOR")];
    const b = await booking(op.id);
    const start = () => op.post(`/bookings/${b.id}/jobs`, { meter_start: "3105" }, undefined, { "Idempotency-Key": "start-1" });
    const job = await start();
    await db.slot.updateMany({ where: { bookingId: b.id, resource: { operatorId: op.id } }, data: { resourceId: (await operatorResource(next.id)).id } });
    expect((await start()).code).toBe("NOT_FOUND");
    expect((await op.post(`/jobs/${job.body.id}/photos`, photo, 1)).code).toBe("NOT_FOUND");
    expect((await next.post(`/jobs/${job.body.id}/photos`, photo, 1)).status).toBe(201);
  });
});

describe("leave", () => {
  const ask = { from_date: "2099-06-25", to_date: "2099-06-27", reason: "Sowing my own field" };

  test("an operator asks for themselves only, and sees only their own requests", async () => {
    const [op, other, manager] = [await signedIn("OPERATOR"), await signedIn("OPERATOR"), await signedIn("MANAGER")];
    const mine = await op.post("/leave", { ...ask, operator_id: other.id });
    expect(mine).toMatchObject({ status: 201, body: { ...ask, operator_id: op.id, operator: "OPERATOR", status: "pending", decided_by: null } });
    expect((await op.post("/leave", { ...ask, from_date: "2099-06-27", to_date: "2099-06-30" })).code).toBe("LEAVE_OVERLAP");
    expect((await op.post("/leave", { ...ask, to_date: "2099-06-24" })).code).toBe("INVALID_INPUT");
    expect((await op.post("/leave", { ...ask, from_date: "2020-01-01" })).code).toBe("PAST_DATE");
    expect((await manager.post("/leave", ask)).code).toBe("OPERATOR_REQUIRED");
    expect((await manager.post("/leave", { ...ask, operator_id: manager.id })).code).toBe("NOT_FOUND");
    expect((await manager.post("/leave", { ...ask, operator_id: other.id })).status).toBe(201);
    expect((await op.get(`/leave?operator_id=${other.id}`)).body.items).toEqual([mine.body]);
    expect((await manager.get("/leave?status=pending")).body.items).toHaveLength(2);
    expect((await op.post(`/leave/${mine.body.id}/approve`, {})).code).toBe("NOT_ALLOWED");
  });

  test("cannot be approved over booked work, and is decided once", async () => {
    const [op, manager] = [await signedIn("OPERATOR"), await signedIn("MANAGER")];
    const { id } = (await op.post("/leave", ask)).body;
    await booking(op.id, { day: "2099-06-28" }); // the day after is fine
    const clash = await booking(op.id, { day: "2099-06-27" });
    expect(await manager.post(`/leave/${id}/approve`, {})).toMatchObject({ status: 409, code: "OPERATOR_BOOKED", body: { error: { booking_ids: [clash.id] } } });
    await db.slot.updateMany({ where: { bookingId: clash.id }, data: { active: false } });
    expect((await manager.post(`/leave/${id}/approve`, {})).body).toMatchObject({ status: "approved", decided_by: manager.id });
    expect((await manager.post(`/leave/${id}/reject`, {})).code).toBe("WRONG_STATUS");
    expect((await manager.post("/leave/999/reject", {})).code).toBe("NOT_FOUND");
  });
});

describe("diesel", () => {
  const fill = { litres: "15", cost: "1380" };

  test("is logged once per job or booked machine, and operators see only their own", async () => {
    const [op, other, manager] = [await signedIn("OPERATOR"), await signedIn("OPERATOR"), await signedIn("MANAGER")];
    const b = await booking(op.id);
    const { equipment_id } = (await op.get(`/bookings/${b.id}/work`)).body.booking.meter;
    const job_id = (await op.post(`/bookings/${b.id}/jobs`, { meter_start: "3105" })).body.id;
    const send = () => op.post("/fuel", { ...fill, job_id, filled_at: "2026-01-15T09:40:00+05:30" }, undefined, { "Idempotency-Key": "fuel-1" });
    const [one, two] = await Promise.all([send(), send()]);
    expect(one).toMatchObject({ status: 201, body: { job_id, equipment_id, litres: "15.00", cost: "1380.00", filled_at: "2026-01-15T04:10:00.000Z", filled_by: op.id } });
    expect(two.body).toEqual(one.body);
    expect((await op.post("/fuel", { ...fill, equipment_id })).body).toMatchObject({ job_id: null, equipment_id });
    expect((await other.post("/fuel", { ...fill, job_id })).code).toBe("NOT_FOUND");
    expect((await other.post("/fuel", { ...fill, equipment_id })).code).toBe("NOT_FOUND");
    expect((await op.get("/fuel")).body.items).toHaveLength(2);
    expect((await other.get("/fuel")).body.items).toEqual([]);
    expect((await manager.get(`/fuel?job_id=${job_id}`)).body.items).toEqual([one.body]);
  });

  test("refuses bad amounts, a future time, and both or neither of job and machine", async () => {
    const manager = await signedIn("MANAGER");
    const equipment_id = (await tractor()).equipmentId!;
    for (const bad of [{ litres: "0" }, { cost: "0.00" }, { litres: 15 }, { job_id: 1 }, { equipment_id: undefined }, { filled_at: "2026-01-15" }]) {
      expect((await manager.post("/fuel", { ...fill, equipment_id, ...bad })).code).toBe("INVALID_INPUT");
    }
    expect((await manager.post("/fuel", { ...fill, equipment_id, filled_at: "2099-01-01T00:00:00Z" })).code).toBe("FUTURE_TIME");
    for (const role of ["MECHANIC", "FARMER"] as const) {
      const c = await signedIn(role);
      expect([(await c.post("/fuel", fill)).code, (await c.get("/fuel")).code, (await c.get("/hours")).code]).toEqual(Array(3).fill("NOT_ALLOWED"));
    }
  });
});

test("hours add up finished work for one operator, by the day in India", async () => {
  const [op, other, manager] = [await signedIn("OPERATOR"), await signedIn("OPERATOR"), await signedIn("MANAGER")];
  const jobs = [];
  for (const extra of [{}, { meter_end: "3109", idle_hours: "1", idle_reason: "Rain" }]) jobs.push(await finished(op, (await booking(op.id)).id, extra));
  await started(op, (await booking(op.id)).id); // still running, so not counted
  const ids = jobs.map((j) => Number(j.path.split("/").at(-1)));
  await db.job.update({ where: { id: ids[0] }, data: { finishedAt: new Date("2026-06-14T18:29:00Z") } }); // 14 June, 23:59
  await db.job.update({ where: { id: ids[1] }, data: { finishedAt: new Date("2026-06-14T18:30:00Z") } }); // 15 June, 00:00
  expect((await op.get("/hours?from=2026-06-01&to=2026-06-15")).body).toMatchObject({
    operator_id: op.id, meter_hours: "6.80", idle_hours: "1.00", items: [{ job_id: ids[1], meter_hours: "4.00" }, { job_id: ids[0], meter_hours: "2.80" }],
  });
  expect((await op.get(`/hours?to=2026-06-14&operator_id=${other.id}`)).body).toMatchObject({ operator_id: op.id, from: "2026-06-01", meter_hours: "2.80" });
  expect((await manager.get(`/hours?to=2026-06-15&operator_id=${other.id}`)).body).toMatchObject({ meter_hours: "0.00", items: [] });
  expect((await manager.get("/hours")).code).toBe("OPERATOR_REQUIRED");
  for (const period of ["from=2026-06-02&to=2026-06-01", "from=2026-01-01&to=2026-06-01"]) expect((await op.get(`/hours?${period}`)).code).toBe("BAD_PERIOD");
});

test("the database itself refuses approved work without a photo or an approval", async () => {
  const op = await signedIn("OPERATOR");
  const job = await finished(op, (await booking(op.id)).id);
  const id = Number(job.path.split("/").at(-1));
  await expect(db.job.update({ where: { id }, data: { status: "APPROVED" } })).rejects.toThrow();
  await expect(db.job.update({ where: { id }, data: { photoId: null } })).rejects.toThrow();
});
describe("offline field work", () => {
  test("checks the locked assignment after checking for receipts and before applying each mutation", async () => {
    const op = await signedIn("OPERATOR");
    const b = await booking(op.id);
    const path = `/bookings/${b.id}/jobs`;
    const getSnapshot = async () => {
      const { booking: row, job } = (await op.get("/bookings?field_work=1")).body.items[0];
      return JSON.stringify([row.id, row.start_at, row.end_at, row.resource_ids, row.field.id, row.field.area_acres,
        row.status, job?.id ?? null, job?.version ?? null, row.meter.last_reading]);
    };
    const headers = { "X-Operator-Id": String(op.id), "X-Work-Snapshot": await getSnapshot(), "Idempotency-Key": "offline" };
    const body = { meter_start: "3106" };
    expect((await op.post(path, body, undefined, { ...headers, "X-Operator-Id": "0" })).code).toBe("ACCOUNT_CHANGED");
    await db.booking.update({ where: { id: b.id }, data: { endAt: new Date("2027-06-15T10:00:00+05:30") } });
    expect((await op.post(path, body, undefined, headers)).code).toBe("WORK_CHANGED");
    headers["X-Work-Snapshot"] = await getSnapshot();
    const first = await op.post(path, body, undefined, headers);
    expect(first.status).toBe(201);
    expect(await op.post(path, body, undefined, headers)).toEqual(first);
    const job = first.body.id;
    const url = `/jobs/${job}/photos`;
    expect((await op.post(url, photo, 1, headers)).code).toBe("WORK_CHANGED");
    headers["X-Work-Snapshot"] = await getSnapshot();
    const uploaded = await op.post(url, photo, 1, headers);
    expect(uploaded.status).toBe(201);
    expect(await op.post(url, photo, 1, headers)).toEqual(uploaded);
    expect(await db.jobPhoto.count()).toBe(1);
    const fill = { job_id: job, litres: "2", cost: "200" };
    expect((await op.post("/fuel", fill, undefined, headers)).code).toBe("WORK_CHANGED");
    headers["X-Work-Snapshot"] = await getSnapshot();
    for (let attempt = 0; attempt < 2; attempt++) {
      expect((await op.post("/fuel", fill, undefined, headers)).status).toBe(201);
      expect((await op.post(`/jobs/${job}/finish`, done(uploaded.body.id), 2, headers)).status).toBe(200);
    }
    expect(await db.fuelFill.count()).toBe(1);
  });

  test("a reassigned machine, unavailable equipment and cancellation stop an offline start", async () => {
    const op = await signedIn("OPERATOR");
    const machine = await tractor();
    const other = await tractor();
    const b = await booking(op.id, { machineId: machine.id });
    const row = (await op.get(`/bookings/${b.id}/work`)).body.booking;
    const headers = { "X-Operator-Id": String(op.id), "X-Work-Snapshot": JSON.stringify([
      row.id, row.start_at, row.end_at, row.resource_ids, row.field.id, row.field.area_acres, row.status, null, null, row.meter.last_reading,
    ]) };
    const attempt = () => op.post(`/bookings/${b.id}/jobs`, { meter_start: "3106" }, undefined, headers);
    await db.equipment.update({ where: { id: machine.equipmentId! }, data: { inUse: false } });
    expect((await attempt()).code).toBe("MACHINE_UNAVAILABLE");
    await db.slot.updateMany({ where: { resourceId: machine.id }, data: { resourceId: other.id } });
    expect((await attempt()).code).toBe("WORK_CHANGED");
    await db.slot.updateMany({ where: { bookingId: b.id }, data: { active: false } });
    await db.booking.update({ where: { id: b.id }, data: { status: "CANCELLED" } });
    expect((await attempt()).code).toBe("NOT_FOUND");
    expect(await db.job.count()).toBe(0);
  });

  test("pause, resume and breakdown receipts are replayable", async () => {
    const op = await signedIn("OPERATOR");
    const b = await booking(op.id);
    const job = await started(op, b.id);
    for (const [path, payload] of [
      [job.path + "/pause", { reason: "rain" }],
      [job.path + "/resume", { hours: "1" }],
      ["/breakdowns", { booking_id: b.id, issue: "Flat tyre" }],
    ] as const) {
      const { booking: row, job: current } = (await op.get(`/bookings/${b.id}/work`)).body;
      const headers = { "Idempotency-Key": "replay", "X-Operator-Id": String(op.id), "X-Work-Snapshot": JSON.stringify([
        row.id, row.start_at, row.end_at, row.resource_ids, row.field.id, row.field.area_acres, row.status, current.id, current.version, row.meter.last_reading,
      ]) };
      const post = () => op.post(path, payload, current.version, headers);
      const first = await post();
      expect(first.status).toBe(path === "/breakdowns" ? 201 : 200);
      expect(await post()).toEqual(first);
    }
    expect(await db.jobPause.count()).toBe(2);
    expect(await db.maintenanceTicket.count()).toBe(1);
  });
});
