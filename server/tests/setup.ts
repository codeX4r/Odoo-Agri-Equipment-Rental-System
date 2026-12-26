/** Uses an in-memory Postgres and a private redis-server, so tests never touch the services in .env. */
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll } from "vitest";

const pg = await PGlite.create();
for (const dir of readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  await pg.exec(readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8"));
}
const server = new PGLiteSocketServer({ db: pg, port: 0, host: "127.0.0.1", maxConnections: 20 });
await server.start();

const redisPort = await new Promise<number>((done) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address() as AddressInfo;
    probe.close(() => done(port));
  });
});
const redisServer = spawn("redis-server", ["--port", String(redisPort), "--bind", "127.0.0.1", "--save", ""], { stdio: "ignore" });
await new Promise<void>((done, fail) => {
  redisServer.once("spawn", done);
  redisServer.once("error", () => fail(new Error("Tests need redis-server on the PATH.")));
});

// Set before the app loads. Values already set win over .env.
process.env.NODE_ENV = "test";
for (const name of ["ACCOUNT_ID", "BUCKET", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY", "PUBLIC_URL"]) process.env[`R2_${name}`] = "";
process.env.DATABASE_URL = `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
process.env.REDIS_URL = `redis://127.0.0.1:${redisPort}`;

const { redis } = await import("../src/redis.js");
await redis.ping(); // waits for the connection

afterAll(async () => {
  const { db } = await import("../src/db.js");
  if (redis.isOpen) redis.destroy();
  redisServer.kill();
  await db.$disconnect();
  await server.stop();
  await pg.close();
});
