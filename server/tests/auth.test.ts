import { beforeEach, describe, expect, test } from "vitest";
import { db } from "../src/db.js";
import { normalizePhone } from "../src/lib/identity.js";
import { hashPassword } from "../src/lib/password.js";
import { redis } from "../src/redis.js";
import { addUser, base, Client, PASSWORD, signedIn, startServer } from "./helpers.js";

startServer();

describe("farmer registration", () => {
  const path = "/api/v1/auth/register";
  const form = { name: "Demo Farmer", email: "new@x.example", phone: "9000000200", village: "Sanwer", district_id: 0, password: PASSWORD };
  beforeEach(async () => {
    form.district_id = (await db.district.create({ data: { state: "Kerala", name: "Test district" } })).id;
  });

  test("anyone can register a farmer, then sign in without a temporary password", async () => {
    const c = new Client();
    const created = await c.call("POST", path, { ...form, name: " Demo Farmer ", email: " NEW@X.EXAMPLE " });
    expect(created.status).toBe(201);
    expect(created.setCookie).toBeNull();
    expect(created.body).toEqual({
      id: expect.any(Number), name: form.name, email: form.email, phone: form.phone,
      role: "farmer", active: true, must_change_password: false,
    });
    expect((await c.call("GET", "/api/v1/auth/me")).status).toBe(401);
    expect((await c.login(form.email)).body.user).toEqual(created.body);
    expect((await c.call("GET", "/api/v1/users")).code).toBe("NOT_ALLOWED");
    expect((await c.call("GET", "/api/v1/me/farmer")).body).toMatchObject({
      name: form.name, phone: form.phone, village: "Sanwer", district: { state: "Kerala", name: "Test district", acres_per_bigha: null },
    });
  });

  test("needs a mobile number, village and known district, and never opens a record staff already have", async () => {
    const c = new Client();
    for (const missing of ["phone", "village", "district_id"]) {
      expect((await c.call("POST", path, { ...form, [missing]: undefined })).code).toBe("INVALID_INPUT");
    }
    expect((await c.call("POST", path, { ...form, district_id: 999999 })).code).toBe("UNKNOWN_DISTRICT");
    expect(await db.user.count()).toBe(0);
    await db.farmer.create({ data: { name: "Known", phone: form.phone, village: "V", districtId: form.district_id } });
    expect((await c.call("POST", path, form)).status).toBe(201);
    await c.login(form.email);
    expect((await c.call("GET", "/api/v1/me/farmer")).code).toBe("PROFILE_MISSING");
    expect((await c.call("GET", "/api/v1/me/schemes")).code).toBe("PROFILE_MISSING");
  });

  test("registration rejects role selection and account controls, even for an owner", async () => {
    const owner = await signedIn("OWNER", "o@x.example");
    for (const role of ["owner", "manager", "operator", "mechanic", "FARMER", "admin"]) {
      expect(await owner.call("POST", path, { ...form, role })).toMatchObject({ status: 422, code: "INVALID_INPUT" });
    }
    const c = new Client();
    for (const extra of [{ role: "owner" }, { active: false }, { must_change_password: true }, { temporary_password: PASSWORD }]) {
      expect((await c.call("POST", path, { ...form, ...extra })).code).toBe("INVALID_INPUT");
    }
    expect(await db.user.count()).toBe(1);
  });

  test("accepts a Hindi name, and two sign-ups at the same moment create one account", async () => {
    const body = { ...form, name: "रामलाल पाटीदार" };
    const both = await Promise.all([new Client().call("POST", path, body), new Client().call("POST", path, body)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(both.find((r) => r.status === 201)!.body.name).toBe(body.name);
  });

  test("validates fields and preserves existing accounts on duplicate email or contact phone", async () => {
    const c = new Client();
    for (const bad of [{ name: " " }, { name: "a\u0000b" }, { email: "invalid" }, { password: "short" }, { phone: "123" }]) {
      expect((await c.call("POST", path, { ...form, ...bad })).code).toBe("INVALID_INPUT");
    }
    const owner = await signedIn("OWNER", "o@x.example");
    expect(await c.call("POST", path, { ...form, email: " O@X.EXAMPLE ", password: "different-password" }))
      .toMatchObject({ status: 409, code: "ALREADY_EXISTS" });
    expect((await new Client().login("o@x.example")).body.user).toMatchObject({ id: owner.id, role: "owner" });
    expect(await c.call("POST", path, { ...form, phone: "+91 90000-00299" }))
      .toMatchObject({ status: 201, body: { phone: "9000000299" } });
    expect((await c.call("POST", path, { ...form, email: "other@x.example", phone: "9000000299" })).code).toBe("ALREADY_EXISTS");
    expect(await db.user.count({ where: { role: "FARMER" } })).toBe(1);
  });
});

describe("sign in", () => {
  test("works with email in any letter case, not with phone, and never returns the hash", async () => {
    await addUser("OPERATOR", "op@x.example", { phone: "9000000206" });
    for (const id of ["op@x.example", " OP@X.example "]) {
      const res = await new Client().login(id);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ role: "operator", phone: "9000000206" });
      expect(JSON.stringify(res.body)).not.toContain("argon2");
      expect(res.setCookie).toMatch(/HttpOnly/i);
      expect(res.setCookie).toMatch(/SameSite=Lax/i);
    }
    expect((await new Client().login("9000000206")).code).toBe("INVALID_INPUT");
  });

  test("gives the same answer for wrong password, unknown email and blocked staff or farmers", async () => {
    await addUser("MANAGER", "a1@x.example");
    await addUser("MANAGER", "a2@x.example", { active: false });
    await addUser("FARMER", "a3@x.example", { active: false });
    const c = new Client();
    const answers = [
      await c.login("a1@x.example", "wrong-password"),
      await c.login("nobody@x.example"),
      await c.login("a2@x.example"),
      await c.login("a3@x.example"),
    ];
    for (const a of answers) expect(a).toMatchObject({ status: 401, body: answers[0]!.body, setCookie: null });
  });

  test("a demo farmer can sign in with a short string password and only gets the stored role", async () => {
    const email = "farmer@dharti.example";
    const password = "54321";
    await addUser("FARMER", email, { name: "Demo Farmer", passwordHash: await hashPassword(password) });
    const c = new Client();
    expect((await c.call("POST", "/api/v1/auth/login", { email, password: Number(password) })).code).toBe("INVALID_INPUT");
    const login = await c.call("POST", "/api/v1/auth/login", { email, password, role: "owner" });
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ email, name: "Demo Farmer", role: "farmer", phone: null, must_change_password: false });
    expect((await c.call("GET", "/api/v1/auth/me")).body).toEqual(login.body);
    expect((await c.call("POST", "/api/v1/auth/password", { current_password: password, new_password: "short" })).code).toBe("INVALID_INPUT");
    expect((await c.call("POST", "/api/v1/auth/logout")).status).toBe(204);
    expect((await c.call("GET", "/api/v1/auth/me")).code).toBe("NOT_SIGNED_IN");
  });

  test("stops guessing after 5 failures", async () => {
    await addUser("MANAGER", "guess@x.example");
    const c = new Client();
    for (let i = 0; i < 5; i++) expect((await c.login("guess@x.example", "wrong")).status).toBe(401);
    expect(await c.login("guess@x.example")).toMatchObject({ status: 429, code: "TOO_MANY_ATTEMPTS" });
  });

  test("rejects bad input without a server error", async () => {
    const c = new Client();
    expect((await c.call("POST", "/api/v1/auth/login", "{oops")).status).toBe(400);
    expect((await c.call("POST", "/api/v1/auth/login")).status).toBe(422);
    expect((await c.call("POST", "/api/v1/auth/login", { email: { a: 1 }, password: "x" })).status).toBe(422);
  });
});

describe("sessions", () => {
  test("needs a cookie, and logout ends the session on the server", async () => {
    expect((await new Client().call("GET", "/api/v1/auth/me")).status).toBe(401);
    const c = await signedIn("MANAGER", "m@x.example");
    const old = c.cookie;
    expect((await c.call("GET", "/api/v1/auth/me")).body.user.role).toBe("manager");
    expect((await c.call("POST", "/api/v1/auth/logout")).status).toBe(204);
    c.cookie = old;
    expect((await c.call("GET", "/api/v1/auth/me")).status).toBe(401);
  });

  test("expires, and stores only a hash of the cookie", async () => {
    const c = await signedIn("MANAGER", "m@x.example");
    const [session] = await db.session.findMany();
    expect(c.cookie).not.toContain(session!.tokenHash);
    await db.session.updateMany({ data: { expiresAt: new Date(0) } });
    expect((await c.call("GET", "/api/v1/auth/me")).status).toBe(401);
  });

  test("writes need the CSRF token", async () => {
    const c = await signedIn("OWNER", "o@x.example");
    for (const token of ["", "wrong"]) {
      expect((await c.call("POST", "/api/v1/auth/logout", undefined, { "X-CSRF-Token": token })).code).toBe("BAD_CSRF_TOKEN");
    }
  });

  test("changing password signs out other devices", async () => {
    const c = await signedIn("MANAGER", "m@x.example");
    const other = new Client();
    await other.login("m@x.example");
    const change = (current_password: string, new_password: string) => c.call("POST", "/api/v1/auth/password", { current_password, new_password });
    expect((await change("wrong", "another-pass-2")).code).toBe("WRONG_PASSWORD");
    expect((await change(PASSWORD, "short")).code).toBe("INVALID_INPUT");
    expect((await change(PASSWORD, PASSWORD)).code).toBe("SAME_PASSWORD");
    const oldCsrf = c.csrf;
    expect((await change(PASSWORD, "another-pass-2")).status).toBe(200);
    expect((await c.call("POST", "/api/v1/auth/logout", undefined, { "X-CSRF-Token": oldCsrf })).code).toBe("BAD_CSRF_TOKEN");
    expect((await c.call("GET", "/api/v1/auth/me")).status).toBe(200);
    expect((await other.call("GET", "/api/v1/auth/me")).status).toBe(401);
    expect((await new Client().login("m@x.example")).status).toBe(401);
  });
});

describe("staff accounts", () => {
  test("only the owner can use them", async () => {
    for (const role of ["MANAGER", "OPERATOR", "MECHANIC", "FARMER"] as const) {
      const c = await signedIn(role, `${role.toLowerCase()}@x.example`);
      expect((await c.call("GET", "/api/v1/users")).code).toBe("NOT_ALLOWED");
      expect((await c.call("POST", "/api/v1/users", {})).code).toBe("NOT_ALLOWED");
      expect((await c.call("PATCH", `/api/v1/users/${c.id}`, { role: "owner" })).code).toBe("NOT_ALLOWED");
    }
    expect((await new Client().call("GET", "/api/v1/users")).status).toBe(401);
  });

  test("the owner can block or reset a farmer, but not turn one into staff", async () => {
    const owner = await signedIn("OWNER", "o@x.example");
    const farmer = await signedIn("FARMER", "f@x.example");
    const list = await owner.call("GET", "/api/v1/users");
    expect(list.body.items).toEqual([expect.objectContaining({ id: owner.id })]);
    expect(await owner.call("PATCH", `/api/v1/users/${farmer.id}`, { role: "manager" })).toMatchObject({
      status: 409, code: "FARMER_ACCOUNT",
    });
    expect((await farmer.call("GET", "/api/v1/auth/me")).body.user.role).toBe("farmer");
    const farmers = await owner.call("GET", "/api/v1/users?type=farmer&search=FARM");
    expect(farmers.body).toEqual({ items: [expect.objectContaining({ id: farmer.id, role: "farmer" })], next_cursor: null });
    expect((await owner.call("PATCH", `/api/v1/users/${farmer.id}`, { active: false })).status).toBe(200);
    expect((await farmer.call("GET", "/api/v1/auth/me")).status).toBe(401);
    expect((await farmer.login("f@x.example")).code).toBe("WRONG_LOGIN");
    await owner.call("PATCH", `/api/v1/users/${farmer.id}`, { active: true, temporary_password: "temporary-123" });
    expect((await farmer.login("f@x.example", "temporary-123")).body.user.must_change_password).toBe(true);
    expect((await farmer.call("GET", "/api/v1/me/farmer")).code).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  test("the owner adds staff, who must set their own password first", async () => {
    const owner = await signedIn("OWNER", "o@x.example");
    const body = { name: "New Operator", email: "New@x.example", role: "operator", temporary_password: "temporary-123" };
    expect(await owner.call("POST", "/api/v1/users", body)).toMatchObject({ status: 201, body: { email: "new@x.example", role: "operator", must_change_password: true } });
    expect((await owner.call("POST", "/api/v1/users", body)).code).toBe("ALREADY_EXISTS");
    for (const bad of [{ role: "farmer" }, { role: "admin" }, { temporary_password: "short" }, { active: true }]) {
      expect((await owner.call("POST", "/api/v1/users", { ...body, email: "b@x.example", ...bad })).code).toBe("INVALID_INPUT");
    }
    const c = new Client();
    expect((await c.login("new@x.example", "temporary-123")).status).toBe(200);
    expect((await c.call("GET", "/api/v1/bookings")).code).toBe("PASSWORD_CHANGE_REQUIRED");
    const manager = await signedIn("MANAGER", "m@x.example");
    expect((await manager.call("POST", "/api/v1/users", body)).code).toBe("NOT_ALLOWED");
    expect(JSON.stringify(await db.activity.findMany())).not.toContain("temporary-123");
  });

  test("staff must replace an owner-issued temporary password first", async () => {
    const owner = await signedIn("OWNER", "o@x.example");
    const staff = await addUser("OWNER", "new@x.example");
    const reset = await owner.call("PATCH", `/api/v1/users/${staff.id}`, { temporary_password: "temporary-123" });
    expect(reset).toMatchObject({ status: 200, body: { must_change_password: true } });
    const c = new Client();
    await c.login("new@x.example", "temporary-123");
    expect((await c.call("GET", "/api/v1/users")).code).toBe("PASSWORD_CHANGE_REQUIRED");
    await c.call("POST", "/api/v1/auth/password", { current_password: "temporary-123", new_password: "my-own-pass-9" });
    expect((await c.call("GET", "/api/v1/users")).status).toBe(200);
  });

  test("checks staff updates", async () => {
    const owner = await signedIn("OWNER", "o@x.example");
    const staff = await addUser("OPERATOR", "a@x.example");
    for (const bad of [{}, { name: "a\u0000" }, { email: "new@x.example" }, { role: "farmer" }, { role: "admin" }, { phone: "123" }, { temporary_password: "short" }]) {
      expect((await owner.call("PATCH", `/api/v1/users/${staff.id}`, bad)).code).toBe("INVALID_INPUT");
    }
    expect((await owner.call("PATCH", "/api/v1/users/abc", { name: "B" })).status).toBe(422);
    expect((await owner.call("PATCH", "/api/v1/users/999999", { name: "B" })).status).toBe(404);
  });

  test("blocking, changing role or resetting a password signs the person out", async () => {
    const owner = await signedIn("OWNER", "o@x.example");
    const changes = [{ active: false }, { role: "mechanic" }, { temporary_password: "temporary-123" }];
    for (const [i, change] of changes.entries()) {
      const c = await signedIn("MANAGER", `m${i}@x.example`);
      expect((await owner.call("PATCH", `/api/v1/users/${c.id}`, change)).status).toBe(200);
      expect((await c.call("GET", "/api/v1/auth/me")).status).toBe(401);
    }
  });

  test("an owner cannot lock themselves out, even with two owners acting together", async () => {
    const a = await signedIn("OWNER", "a@x.example");
    const b = await signedIn("OWNER", "b@x.example");
    expect((await a.call("PATCH", `/api/v1/users/${a.id}`, { active: false })).code).toBe("OWN_ACCOUNT");
    await Promise.all([
      a.call("PATCH", `/api/v1/users/${b.id}`, { active: false }),
      b.call("PATCH", `/api/v1/users/${a.id}`, { active: false }),
    ]);
    expect(await db.user.count({ where: { role: "OWNER", active: true } })).toBe(1);
  });
});

test("health, unknown routes and allowed origin", async () => {
  const c = new Client();
  expect((await c.call("GET", "/api/v1/health")).body).toEqual({ status: "ok" });
  for (const path of ["/nope", "/api/v1/nope", "/health", "/auth/me", "/bookings", "/api/auth/me", "/api/v2/auth/me"]) { // nothing answers outside /api/v1
    expect((await c.call("GET", path)).code).toBe("NOT_FOUND");
  }
  const res = await fetch(`${base}/api/v1/health`, { headers: { Origin: "https://evil.example" } });
  expect(res.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
});

describe("attempt counters in Redis", () => {
  test("expire by themselves, hold no email address, and good sign-ins are not counted", async () => {
    await redis.flushAll();
    await addUser("MANAGER", "count@x.example");
    const c = new Client();
    for (let i = 0; i < 7; i++) expect((await c.login("count@x.example")).status).toBe(200);
    expect((await c.login("count@x.example", "wrong")).status).toBe(401);
    const keys = await redis.keys("dharti:attempts:*");
    expect(keys).toHaveLength(2);
    for (const key of keys) {
      expect(key).not.toContain("count@");
      expect(await redis.get(key)).toBe("1");
      expect(await redis.ttl(key)).toBeGreaterThan(0);
    }
  });

  test("limits registration to 50 per address", async () => {
    await redis.flushAll();
    const c = new Client();
    for (let i = 0; i < 50; i++) expect((await c.call("POST", "/api/v1/auth/register", {})).status).toBe(422);
    expect((await c.call("POST", "/api/v1/auth/register", {})).code).toBe("TOO_MANY_ATTEMPTS");
  });

  test("while Redis is down, sign-in and registration pause but open sessions keep working", async () => {
    const c = await signedIn("MANAGER", "m@x.example");
    await redis.close();
    try {
      expect(await new Client().login("m@x.example")).toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" });
      expect((await new Client().call("POST", "/api/v1/auth/register", {})).status).toBe(503);
      expect((await c.call("GET", "/api/v1/auth/me")).status).toBe(200);
      expect(await c.call("GET", "/api/v1/health")).toMatchObject({ status: 503, body: { status: "redis_unavailable" } });
    } finally {
      await redis.connect();
    }
    expect((await new Client().login("m@x.example")).status).toBe(200);
  });
});

test("phone formats", () => {
  expect(["9000000206", "+91 90000-00206", "09000000206"].map(normalizePhone)).toEqual(Array(3).fill("9000000206"));
  expect(["123", "1000000206", "a@b.c", ""].map(normalizePhone)).toEqual(Array(4).fill(null));
});
