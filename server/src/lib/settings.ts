import type { Prisma } from "../generated/prisma/client.js";

/** The one row of prices, put there by a migration. */
export const settings = (tx: Prisma.TransactionClient) => tx.settings.findUniqueOrThrow({ where: { id: 1 } });
