/** An in-memory Postgres with every migration applied, so tests never touch the database in .env. */
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll } from "vitest";

const pg = await PGlite.create();
for (const dir of readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  await pg.exec(readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8"));
}
const server = new PGLiteSocketServer({ db: pg, port: 0, host: "127.0.0.1", maxConnections: 20 });
await server.start();

// Set before the app loads. Values already set win over .env.
process.env.NODE_ENV = "test";
for (const name of ["ACCOUNT_ID", "BUCKET", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY", "PUBLIC_URL"]) process.env[`R2_${name}`] = "";
process.env.DATABASE_URL = `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
process.env.REDIS_URL = "redis://127.0.0.1:1"; // nothing listens here. setup-redis.ts replaces it for tests that sign in.

afterAll(async () => {
  const { db } = await import("../src/db.js");
  await db.$disconnect();
  await server.stop();
  await pg.close();
});
