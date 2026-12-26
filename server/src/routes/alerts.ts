import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { calendar, centreFor, centres, readiness } from "../alerts/calendar.js";
import { explain, forecast } from "../alerts/providers.js";
import { week } from "../alerts/week.js";
import { page, paged, pageQuery, today } from "../lib/input.js";
import { NEEDS } from "../lib/machines.js";
import { currentAuth, requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";
import { isOpen } from "./requests.js";

export const alertsRouter = Router();
const query = pageQuery.extend({ lang: z.enum(["en", "hi"]).default("en") }).strict();

// A catalog check only. Dispatch checks availability for the requested date.
async function farmerServices() {
  const [equipment, operator, pump] = await Promise.all([
    db.resource.findMany({
      where: { equipment: { inUse: true } },
      select: { kind: true }, distinct: ["kind"],
    }),
    db.user.findFirst({ where: { role: "OPERATOR", active: true }, select: { id: true } }),
    db.tool.findFirst({ where: { kind: "WATER_PUMP", inRepair: false }, select: { id: true } }),
  ]);
  const kinds = new Set(equipment.map(r => r.kind));
  if (operator) kinds.add("OPERATOR");
  const services = (["SEED_DRILL", "HARVESTER"] as const)
    .filter(service => NEEDS[service].every(kind => kinds.has(kind)))
    .map(service => service.toLowerCase());
  if (pump) services.push("water_pump");
  return services;
}

alertsRouter.get("/readiness", requireRole("MANAGER"), async (_req, res) => {
  const fields = await db.field.findMany({
    select: { crop: true, farmer: { select: { district: { select: { name: true, state: true } } } } },
  });
  const crops = new Set(fields.filter(f => centreFor(f.farmer.district)).map(f => f.crop));
  res.set("Cache-Control", "private, no-store").json({ items: readiness(crops) });
});

/** For everyone. A farmer sees the city of their own district, and staff the one of the yard. */
alertsRouter.get("/weather", requireRole(...OFFICE, "OPERATOR", "MECHANIC", "FARMER"), async (req, res) => {
  const { user } = currentAuth(req);
  let place: (typeof centres)[number] | undefined = centres[0];
  if (user.role === "FARMER") {
    const farmer = await db.farmer.findUnique({ where: { userId: user.id }, select: { district: { select: { name: true, state: true } } } });
    place = farmer ? centreFor(farmer.district) : undefined;
  }
  res.set("Cache-Control", "private, no-store").json({ weather: place ? await week(place) : null });
});

alertsRouter.get("/", requireRole(...OFFICE, "FARMER"), async (req, res) => {
  const user = currentAuth(req).user;
  const options = query.parse(req.query);
  const date = today();
  const rows = await db.field.findMany({
    where: user.role === "FARMER" ? { farmer: { userId: user.id } } : {},
    ...page(options),
    select: {
      id: true, name: true, crop: true, farmerId: true,
      farmer: { select: { village: true, district: { select: { name: true, state: true } } } },
      _count: { select: { requests: { where: isOpen } } },
      bookings: {
        where: { status: { in: ["QUEUED", "SCHEDULED", "IN_PROGRESS"] } },
        select: { status: true },
      },
    },
  });
  const fields = paged(rows, options.limit, field => {
    const { village, district } = field.farmer;
    const location = centreFor(district)?.name ?? null;
    const count = (status: string) => field.bookings.filter(b => b.status === status).length;
    return {
      id: field.id, name: field.name, crop: field.crop, farmer_id: field.farmerId,
      village, district: district.name, location, calendar: location ? calendar(field.crop, date) : null,
      open: field._count.requests, queued: count("QUEUED"), scheduled: count("SCHEDULED"), running: count("IN_PROGRESS"),
    };
  });
  const history = await db.booking.groupBy({
    by: ["fieldId"], where: { fieldId: { in: fields.items.map(f => f.id) }, status: "COMPLETED" }, _count: true,
  });
  const locations = new Set(fields.items.map(f => f.location));
  const weather = await Promise.all(centres.filter(c => locations.has(c.name)).map(async place => {
    const data = await forecast(place);
    return { city: place.name, forecast: data && { ...data, note: await explain(data.pop >= 50, options.lang) } };
  }));
  const services = user.role === "FARMER" && locations.size ? await farmerServices() : undefined;
  res.set("Cache-Control", "private, no-store").json({
    services,
    ...fields, items: fields.items.map(f => ({ ...f, past: history.find(h => h.fieldId === f.id)?._count ?? 0 })), weather,
  });
});

