/** A private redis-server for the attempt counters. Runs after setup-db.ts. */
import { spawn } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { afterAll } from "vitest";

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
process.env.REDIS_URL = `redis://127.0.0.1:${redisPort}`;

const { redis } = await import("../src/redis.js");
await redis.ping(); // waits for the connection

afterAll(() => {
  if (redis.isOpen) redis.destroy();
  redisServer.kill();
});
