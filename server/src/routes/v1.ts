import { alertsRouter } from "./alerts.js";
import express, { Router } from "express";
import { db } from "../db.js";
import { FIELD_WORK } from "../lib/work.js";
import { redis } from "../redis.js";
import { activityRouter } from "./activity.js";
import { authRouter } from "./auth.js";
import { bighaSizesRouter } from "./bigha-sizes.js";
import { bookingsRouter } from "./bookings.js";
import { breakdownsRouter } from "./breakdowns.js";
import { dispatchRouter, scheduleRouter } from "./dispatch.js";
import { cashRouter } from "./cash.js";
import { districtsRouter, placesRouter } from "./districts.js";
import { equipmentRouter } from "./equipment.js";
import { farmerImportRouter } from "./farmer-import.js";
import { farmerRentalsRouter } from "./choose-times.js";
import { farmersRouter } from "./farmers.js";
import { followUpsRouter } from "./follow-ups.js";
import { fuelRouter } from "./fuel.js";
import { groupsRouter } from "./groups.js";
import { hoursRouter } from "./hours.js";
import { invoicesRouter } from "./invoices.js";
import { jobsRouter } from "./jobs.js";
import { leaveRouter } from "./leave.js";
import { loansRouter, subsidiesRouter } from "./loans.js";
import { mechanicRouter } from "./mechanic.js";
import { messagesRouter } from "./messages.js";
import { myFarmerRouter } from "./my-farmer.js";
import { mySchemesRouter } from "./my-schemes.js";
import { myRentalsRouter } from "./my-rentals.js";
import { onlinePayments } from "./online-payments.js";
import { payRouter } from "./pay.js";
import { photosRouter } from "./photos.js";
import { ratesRouter } from "./rates.js";
import { repairsRouter } from "./repairs.js";
import { reportsRouter } from "./reports.js";
import { pushRouter } from "./push.js";
import { publicRequestsRouter, requestsRouter } from "./requests.js";
import { settingsRouter } from "./settings.js";
import { telephonyRouter } from "./telephony.js";
import { toolsRouter } from "./tools.js";
import { usersRouter } from "./users.js";
import { villagesRouter } from "./villages.js";
import { voiceNotesRouter } from "./voice-notes.js";

/** Everything under /api/v1. Add new routes here. A change that breaks existing clients belongs in a v2 router. */
export const v1 = Router();
v1.use("/jobs", photosRouter); // before the 100 KB limit, because it accepts larger bodies after checking the session
v1.use("/requests", voiceNotesRouter); // the same
v1.use("/integrations/telephony", telephonyRouter); // reads the exact bytes, because they are signed
v1.use(express.json({ limit: "100kb" }));

v1.get("/health", async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error("Database check failed", err);
    res.status(503).json({ status: "database_unavailable" });
    return;
  }
  if (!redis.isReady) {
    res.status(503).json({ status: "redis_unavailable" });
    return;
  }
  res.json({ status: "ok" });
});

v1.use("/auth", authRouter);
v1.use("/alerts", alertsRouter);
v1.use("/users", usersRouter);
v1.use("/bigha-sizes", bighaSizesRouter);
v1.use("/districts", districtsRouter);
v1.use("/places", placesRouter);
v1.use("/farmers/import", farmerImportRouter);
v1.use("/farmers/:farmerId/rentals", farmerRentalsRouter);
v1.use("/farmers", farmersRouter);
v1.use("/me/farmer", myFarmerRouter);
v1.use("/me/rentals", myRentalsRouter);
v1.use("/me/payments", onlinePayments("me/payments", "FARMER"));
v1.use("/online-payments", onlinePayments("online-payments", ...FIELD_WORK));
v1.use("/me/schemes", mySchemesRouter);
v1.use("/mechanic", mechanicRouter);
v1.use("/public/requests", publicRequestsRouter); // the only business route without sign-in
v1.use("/rates", ratesRouter);
v1.use("/equipment", equipmentRouter);
v1.use("/requests", requestsRouter);
v1.use("/groups", groupsRouter);
v1.use("/bookings", bookingsRouter, dispatchRouter);
v1.use("/schedule", scheduleRouter);
v1.use("/invoices", invoicesRouter);
v1.use("/jobs", jobsRouter);
v1.use("/leave", leaveRouter);
v1.use("/fuel", fuelRouter);
v1.use("/hours", hoursRouter);
v1.use("/settings", settingsRouter);
v1.use("/tools", toolsRouter);
v1.use("/breakdowns", breakdownsRouter);
v1.use("/follow-ups", followUpsRouter);
v1.use("/pay", payRouter);
v1.use("/reports", reportsRouter);
v1.use("/repairs", repairsRouter);
v1.use("/messages", messagesRouter);
v1.use("/activity", activityRouter);
v1.use("/villages", villagesRouter);
v1.use("/loans", loansRouter);
v1.use("/subsidies", subsidiesRouter);
v1.use("/cash", cashRouter);
v1.use("/push", pushRouter);
