import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "./env.js";
import { PrismaClient, type Prisma } from "./generated/prisma/client.js";

/** Runs reads side by side. Inside a transaction there is only one connection, so there they follow each other. */
export async function together<T extends readonly (() => Promise<unknown>)[]>(tx: Prisma.TransactionClient, reads: readonly [...T]) {
  const results: unknown[] = [];
  if (tx === db) results.push(...(await Promise.all(reads.map((read) => read()))));
  else for (const read of reads) results.push(await read());
  return results as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}

/**
 * Opening a connection to a hosted database takes far longer than a query, so idle ones are kept.
 * Four minutes is less than the five after which Neon goes to sleep and closes them itself.
 */
export const db: PrismaClient = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL, idleTimeoutMillis: 4 * 60_000, keepAlive: true }),
});
