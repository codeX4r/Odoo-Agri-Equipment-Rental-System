
-- CreateEnum
CREATE TYPE "RequestChannel" AS ENUM ('CALL', 'MISSED_CALL', 'WHATSAPP', 'WEBSITE');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('NEW', 'CALLBACK', 'CONVERTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'UPI');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "crop" TEXT,
ADD COLUMN     "group_id" INTEGER,
ADD COLUMN     "request_id" INTEGER,
ADD COLUMN     "wait_reason" TEXT;

-- AlterTable
ALTER TABLE "equipment" ADD COLUMN     "in_use" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "service_rates" (
    "service" "Service" NOT NULL,
    "basis" "Basis" NOT NULL,
    "rate" DECIMAL(10,2) NOT NULL,
    "confirmed" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "service_rates_pkey" PRIMARY KEY ("service")
);

-- CreateTable
CREATE TABLE "requests" (
    "id" SERIAL NOT NULL,
    "channel" "RequestChannel" NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT,
    "village" TEXT,
    "district" TEXT,
    "machine" TEXT,
    "crop" TEXT,
    "input_area" DECIMAL(7,2),
    "unit" "AreaUnit",
    "wanted_date" DATE,
    "is_group" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "status" "RequestStatus" NOT NULL DEFAULT 'NEW',
    "close_reason" TEXT,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_groups" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "contact_id" INTEGER NOT NULL,
    "request_id" INTEGER,
    "families" INTEGER NOT NULL,
    "service" "Service" NOT NULL,
    "agreed_rate" DECIMAL(10,2) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "booking_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_events" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" SERIAL NOT NULL,
    "farmer_id" INTEGER NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "promised_on" DATE,
    "reminded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_lines" (
    "job_id" INTEGER NOT NULL,
    "invoice_id" INTEGER NOT NULL,
    "service" "Service" NOT NULL,
    "basis" "Basis" NOT NULL,
    "quantity" DECIMAL(9,2) NOT NULL,
    "rate" DECIMAL(10,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("job_id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" SERIAL NOT NULL,
    "invoice_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_by" INTEGER NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "requests_status_received_at_idx" ON "requests"("status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "booking_groups_request_id_key" ON "booking_groups"("request_id");

-- CreateIndex
CREATE INDEX "booking_events_booking_id_id_idx" ON "booking_events"("booking_id", "id");

-- CreateIndex
CREATE INDEX "invoices_farmer_id_idx" ON "invoices"("farmer_id");

-- CreateIndex
CREATE INDEX "invoice_lines_invoice_id_idx" ON "invoice_lines"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_reference_key" ON "payments"("reference");

-- CreateIndex
CREATE INDEX "payments_invoice_id_idx" ON "payments"("invoice_id");

-- CreateIndex
CREATE INDEX "payments_received_at_idx" ON "payments"("received_at");

-- CreateIndex
CREATE INDEX "bookings_status_start_at_idx" ON "bookings"("status", "start_at");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "booking_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_groups" ADD CONSTRAINT "booking_groups_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_groups" ADD CONSTRAINT "booking_groups_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_received_by_fkey" FOREIGN KEY ("received_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules Prisma cannot express.

-- One machine or operator is never promised twice. [from, until) lets one booking start when another ends.
-- int4range makes this work without the btree_gist extension.
ALTER TABLE "slots" ADD CONSTRAINT "slots_no_overlap" EXCLUDE USING gist (
  int4range("resource_id", "resource_id", '[]') WITH &&,
  tstzrange("busy_from", "busy_until") WITH &&
) WHERE ("active");

ALTER TABLE "service_rates" ADD CONSTRAINT "service_rates_positive" CHECK ("rate" > 0);
ALTER TABLE "booking_groups" ADD CONSTRAINT "booking_groups_positive" CHECK ("agreed_rate" > 0 AND "families" >= 2);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_paid" CHECK ("paid" >= 0 AND "paid" <= "total");
ALTER TABLE "payments" ADD CONSTRAINT "payments_positive" CHECK ("amount" > 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_reference" CHECK (("method" = 'UPI') = ("reference" IS NOT NULL));

-- Prices from the brief. The straw reaper price is a sample until the owner sets it.
INSERT INTO "service_rates" ("service", "basis", "rate", "confirmed", "updated_at") VALUES
  ('ROTAVATOR', 'HOUR', 1000, true, now()),
  ('SEED_DRILL', 'ACRE', 900, true, now()),
  ('HARVESTER', 'ACRE', 2000, true, now()),
  ('STRAW_REAPER', 'ACRE', 800, false, now());

-- Machines the workshop already knows become bookable, so both sides use one list.
INSERT INTO "equipment" ("code", "meter_hours")
  SELECT "machine_code", "meter_hours" FROM "service_plans"
  WHERE lower("machine_type") IN ('tractor', 'harvester', 'straw reaper')
  ON CONFLICT ("code") DO NOTHING;
INSERT INTO "resources" ("kind", "equipment_id")
  SELECT upper(replace(p."machine_type", ' ', '_'))::"ResourceKind", e."id"
  FROM "service_plans" p JOIN "equipment" e ON e."code" = p."machine_code"
  WHERE lower(p."machine_type") IN ('tractor', 'harvester', 'straw reaper')
  ON CONFLICT ("equipment_id") DO NOTHING;
