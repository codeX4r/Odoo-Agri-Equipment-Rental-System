-- Each kind of machine has its own days to come back and to be checked after a hire.
CREATE TABLE "machine_buffers" (
    "kind" "ResourceKind" NOT NULL,
    "return_days" INTEGER NOT NULL,
    "maintenance_days" INTEGER NOT NULL,

    CONSTRAINT "machine_buffers_pkey" PRIMARY KEY ("kind")
);
ALTER TABLE "machine_buffers" ADD CONSTRAINT "machine_buffers_days" CHECK ("kind" <> 'OPERATOR' AND "return_days" BETWEEN 0 AND 30 AND "maintenance_days" BETWEEN 0 AND 30);
-- A harvester has the most to clean and check. The others keep two days in all.
INSERT INTO "machine_buffers" ("kind", "return_days", "maintenance_days") VALUES ('TRACTOR', 1, 1), ('SEED_DRILL', 1, 1), ('HARVESTER', 1, 3), ('STRAW_REAPER', 1, 1);

ALTER TABLE "settings" DROP CONSTRAINT "settings_booking_types";
ALTER TABLE "settings" DROP COLUMN "release_days", DROP COLUMN "maintenance_days";
ALTER TABLE "settings" ADD CONSTRAINT "settings_acre_discount" CHECK ("acre_discount_from" > 0 AND "acre_discount_percent" BETWEEN 0 AND 90);

-- Columns that are searched often and had no index.
CREATE INDEX "bookings_field_id_idx" ON "bookings"("field_id");
CREATE INDEX "bookings_status_service_received_at_id_idx" ON "bookings"("status", "service", "received_at", "id");
CREATE INDEX "requests_field_id_idx" ON "requests"("field_id");
CREATE INDEX "notices_booking_id_idx" ON "notices"("booking_id");
CREATE INDEX "notices_invoice_id_idx" ON "notices"("invoice_id");
CREATE INDEX "jobs_finished_at_idx" ON "jobs"("finished_at");
