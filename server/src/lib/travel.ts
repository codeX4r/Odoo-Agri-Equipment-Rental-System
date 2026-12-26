import type { Prisma } from "../generated/prisma/client.js";

/** One spelling per village, whatever the capitals or spaces. */
export const villageKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
export const travelTo = async (tx: Prisma.TransactionClient, village: string) =>
  (await tx.village.findUnique({ where: { key: villageKey(village) } }))?.travelMinutes ?? null;
