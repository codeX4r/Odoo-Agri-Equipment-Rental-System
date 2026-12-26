import type { Basis, Prisma, Service } from "../generated/prisma/client.js";
import { settings } from "./settings.js";

export type Price = { basis: Basis; rate: Prisma.Decimal; fullRate: Prisma.Decimal; discountPercent: number };

/** What a service costs today when it is booked this way. Many acres in one booking get a lower rate. */
export async function priceFor(tx: Prisma.TransactionClient, service: Service, basis: Basis, acres?: Prisma.Decimal): Promise<Price> {
  const usual = await tx.serviceRate.findUniqueOrThrow({ where: { service } });
  const { rate } = usual.basis === basis ? usual : await tx.otherRate.findUniqueOrThrow({ where: { service_basis: { service, basis } } });
  const { acreDiscountFrom, acreDiscountPercent } = await settings(tx);
  const discountPercent = basis === "ACRE" && acres?.gte(acreDiscountFrom) ? acreDiscountPercent : 0;
  return { basis, rate: rate.times(100 - discountPercent).div(100).toDecimalPlaces(2), fullRate: rate, discountPercent };
}
