import { type AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { app } from "../src/app.js";
import { db } from "../src/db.js";
import { hashPassword } from "../src/lib/password.js";

const save = vi.hoisted(() => vi.fn(async () => "repairs/private.jpg"));
vi.mock("../src/lib/storage.js", async original => ({
  ...await original<typeof import("../src/lib/storage.js")>(), saveImage: save, readImage: async () => Buffer.from("image"),
}));

test("mechanic workshop, service schedule and atomic parts accounting", async () => {
  expect(process.env.DATABASE_URL).toContain("127.0.0.1");
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", () => resolve(null)));
  const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/v1";
  const password = "test-password-123";
  const passwordHash = await hashPassword(password);
  let cookie = "", csrf = "";
  async function login(role: "MECHANIC" | "OWNER") {
    const email = role.toLowerCase() + "@dharti.example";
    await db.user.create({ data: { role, email, name: role, passwordHash, mustChangePassword: false } });
    const res = await fetch(url + "/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
    });
    expect(res.status).toBe(200);
    cookie = res.headers.get("set-cookie")!.split(";")[0]!;
    csrf = (await res.json()).csrf_token;
  }
  async function call(path: string, status: number, body?: unknown, key: string = randomUUID(), snapshot?: string) {
    const res = await fetch(url + "/mechanic" + path, {
      method: body ? "POST" : "GET", body: JSON.stringify(body),
      headers: { ...(snapshot && { "X-Ticket-Snapshot": snapshot }), cookie, "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": key },
    });
    const json = await res.json();
    expect(res.status, path + JSON.stringify(json)).toBe(status);
    return json;
  }
  try {
    await call("/dashboard", 401);
    await login("OWNER");
    await call("/dashboard", 403);
    await login("MECHANIC");
    expect((await fetch(url + "/auth/me", { headers: { cookie, "X-Portal-Account": "farmer:1" } })).status).toBe(403);
    const token = csrf;
    csrf = "";
    await call("/parts", 403, {});
    csrf = token;
    const machine_code = "HV-02";
    const plan = { machine_code, machine_type: "Harvester", meter_hours: "1080", next_service_hours: "1000" };
    await call("/service-plans", 201, plan);
    await call("/service-plans/HV-02/meter", 409, { meter_hours: "1" });
    const part = { fits: machine_code, minimum: 2, unit_price: "12.55" };
    const a = await call("/parts", 201, { ...part, name: "Seal", stock: 1 });
    const b = await call("/parts", 201, { ...part, name: "Belt", stock: 0 });
    const report = { machine_code, kind: "breakdown", issue: "Belt snapped" };
    const ticket = await call("/tickets", 201, report, "report");
    expect(await call("/tickets", 201, report, "report")).toEqual(ticket);
    await call("/tickets", 409, { ...report, issue: "Other" }, "report");
    await call("/tickets", 409, report);
    const dashboard = await call("/dashboard", 200);
    expect(dashboard).toMatchObject({ broken_down: 1, overdue: 1, service: [{ hours_left: "-80" }] });
    expect(dashboard.to_buy).toHaveLength(2);
    expect(dashboard.purchase_total).toBe("37.65");
    const cached = await call("/dashboard?offline=1", 200);
    expect(cached.tickets[0].events).toHaveLength(1);
    expect(cached.inventory).toHaveLength(2);
    const photos = "/tickets/" + ticket.id + "/photos";
    const key = randomUUID();
    const snapshot = (state: string, count: number) => JSON.stringify([ticket.id, ticket.assigned_at, state, count]);
    const image = { filename: "repair.jpg", content_base64: "/9j/" };
    const original = snapshot("reported", 1);
    const result = await call(photos, 201, image, key, original);
    expect(result).toEqual({ id: ticket.id, photo_id: key });
    expect(await (await fetch(url + "/mechanic" + photos + "/" + key, { headers: { cookie } })).text()).toBe("image");
    const path = "/tickets/" + ticket.id + "/status";
    const fix = { status: "fixed", work_done: "Replaced belt", hours_spent: "2.5",
      parts: [a,b].map(p => ({ part_id: p.id, quantity: 1 })) };
    await call(path, 409, fix);
    await call(path, 200, { status: "in_repair" });
    await call(path, 409, fix);
    expect((await call("/parts", 200)).items[0].stock).toBe(1);
    await call(path, 200, { status: "waiting_for_part", needed_part_id: b.id });
    await call(path, 409, fix);
    await call("/parts/" + b.id + "/receive", 200, { quantity: 2 });
    await call(path, 200, { status: "in_repair" });
    await call(photos, 201, image, key, original);
    await call(photos, 409, image, randomUUID(), original);
    expect(save).toHaveBeenCalledTimes(1);
    await call(path, 409, fix, randomUUID(), snapshot("in_repair", 2));
    await call(path, 409, { ...fix, parts: [] });
    const close = snapshot("in_repair", 4);
    expect((await call(path, 200, fix, "close", close)).parts_cost).toBe("25.1");
    await call(path, 200, fix, "close", close);
    expect((await call("/parts", 200)).items[1].stock).toBe(1);
    await call(path, 409, fix);
    expect((await call("/tickets/" + ticket.id, 200)).events).toHaveLength(5);
    const service = await call("/tickets", 201, { ...report, kind: "service" });
    const finish = "/tickets/" + service.id + "/status";
    await call(finish, 422, { ...fix, parts: [] });
    await call(finish, 200, { ...fix, parts: [], next_service_hours: "1130" });
    expect((await call("/service-plans", 200)).items[0].due).toBe("due_soon");
    const history = await call("/history/HV-02", 200);
    expect(history).toMatchObject({ parts_cost: "25.1", last_service: { meter_hours: "1080" } });
    expect(history.items).toHaveLength(2);
    expect((await call("/history/HV-02?until=2020-01-01T00:00:00Z", 200)).items).toHaveLength(0);
    expect((await call("/tickets?machine_code=HV-02&limit=1", 200)).next_cursor).toBe(service.id);
  } finally {
    server.close();
  }
}, 30000);
