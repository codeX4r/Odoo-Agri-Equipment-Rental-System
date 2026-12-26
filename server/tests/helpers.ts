import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect } from "vitest";
import { app } from "../src/app.js";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import type { Role } from "../src/generated/prisma/client.js";
import { hashPassword } from "../src/lib/password.js";

export const PASSWORD = "correct-horse-1";
let server: Server;
export let base: string;
let passwordHash: string;

/** Call once at the top of each test file. Every file gets its own database and Redis from the setup files. */
export function startServer() {
  beforeAll(async () => {
    expect(env.DATABASE_URL).toContain("127.0.0.1"); // never the real database
    passwordHash = await hashPassword(PASSWORD);
    await new Promise<void>((done) => (server = app.listen(0, "127.0.0.1", () => done())));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise((done) => server.close(done)));
  beforeEach(async () => {
    await db.activity.deleteMany();
    await db.field.deleteMany();
    await db.farmer.deleteMany();
    await db.district.deleteMany();
    await db.user.deleteMany();
  });
}

export const addUser = (role: Role, email: string, extra = {}) =>
  db.user.create({ data: { name: role, role, email, passwordHash, mustChangePassword: false, ...extra } });

export class Client {
  cookie = "";
  csrf = "";
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", Cookie: this.cookie, "X-CSRF-Token": this.csrf, ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0]!;
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (json?.csrf_token) this.csrf = json.csrf_token;
    return { status: res.status, body: json, code: json?.error?.code as string | undefined, setCookie: set };
  }
  login = (email: string, password = PASSWORD) => this.call("POST", "/api/v1/auth/login", { email, password });
}
export async function signedIn(role: Role, email: string) {
  const user = await addUser(role, email);
  const client = new Client();
  expect((await client.login(email)).status).toBe(200);
  return Object.assign(client, { id: user.id });
}
