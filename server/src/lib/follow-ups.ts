import type { Booking, Prisma } from "../generated/prisma/client.js";
import { ApiError } from "./errors.js";

/** After this the stubble is gone and the next crop is in, so a harvest is no longer offered a straw reaper. */
const STUBBLE_DAYS = 45;
type Tx = Prisma.TransactionClient;
type Work = Pick<Booking, "id" | "fieldId" | "service">;

/** Harvests a farmer can still book a straw reaper for. */
export const recentHarvest = () => ({ createdAt: { gte: new Date(Date.now() - STUBBLE_DAYS * 86_400_000) } }) satisfies Prisma.FollowUpWhereInput;

/** Joins new straw reaper bookings to the last harvest of the same field, whoever made them. */
export async function linkReapers(tx: Tx, bookings: Work[]) {
  const reapers = bookings.filter((b) => b.service === "STRAW_REAPER");
  if (!reapers.length) return;
  const [waiting, linked] = await Promise.all([
    tx.followUp.findMany({ where: { ...recentHarvest(), reaperId: null, harvest: { fieldId: { in: reapers.map((b) => b.fieldId) } } }, select: { id: true, harvest: { select: { fieldId: true } } }, orderBy: { id: "desc" } }),
    tx.followUp.findMany({ where: { reaperId: { in: reapers.map((b) => b.id) } }, select: { reaperId: true } }),
  ]);
  for (const reaper of reapers) {
    if (linked.some((f) => f.reaperId === reaper.id)) continue;
    const place = waiting.findIndex((f) => f.harvest.fieldId === reaper.fieldId);
    if (place < 0) continue;
    const [{ id }] = waiting.splice(place, 1) as [(typeof waiting)[number]];
    await tx.followUp.updateMany({ where: { id, reaperId: null }, data: { status: "BOOKED", reaperId: reaper.id } });
  }
}

/** The office books a straw reaper for one harvest it chose, however old. */
export async function linkFollowUp(tx: Tx, id: number, farmerId: number, reaperId: number) {
  const { count } = await tx.followUp.updateMany({ where: { id, reaperId: null, harvest: { field: { farmerId } } }, data: { status: "BOOKED", reaperId } });
  if (!count) throw new ApiError(409, "WRONG_STATUS", "This harvest already has a straw reaper booking.");
}

/** Every harvest is followed by a straw reaper offer, once. One that is already booked for the field counts as the answer. */
export async function followHarvest(tx: Tx, harvest: Work) {
  if (harvest.service !== "HARVESTER" || (await tx.followUp.findUnique({ where: { harvestId: harvest.id } }))) return;
  const reaper = await tx.booking.findFirst({
    where: { fieldId: harvest.fieldId, service: "STRAW_REAPER", status: { in: ["QUEUED", "SCHEDULED", "IN_PROGRESS"] }, followedUp: null }, select: { id: true }, orderBy: { id: "asc" },
  });
  await tx.followUp.create({ data: { harvestId: harvest.id, ...(reaper && { reaperId: reaper.id, status: "BOOKED" as const }) } });
}
