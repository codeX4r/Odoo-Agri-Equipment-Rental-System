-- CreateEnum
CREATE TYPE "Service" AS ENUM ('ROTAVATOR', 'SEED_DRILL', 'HARVESTER', 'STRAW_REAPER');

-- CreateEnum
CREATE TYPE "Basis" AS ENUM ('HOUR', 'ACRE');

-- CreateEnum
CREATE TYPE "AreaUnit" AS ENUM ('ACRE', 'BIGHA');

-- CreateEnum
CREATE TYPE "ResourceKind" AS ENUM ('TRACTOR', 'ROTAVATOR', 'SEED_DRILL', 'HARVESTER', 'STRAW_REAPER', 'OPERATOR');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('QUEUED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('RUNNING', 'AWAITING_APPROVAL', 'DISPUTED', 'APPROVED', 'INVOICED');

-- CreateEnum
CREATE TYPE "ApprovalBasis" AS ENUM ('FARMER', 'DISPUTE_RESOLUTION');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "farmers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "village" TEXT NOT NULL,
    "district" TEXT NOT NULL,

    CONSTRAINT "farmers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fields" (
    "id" SERIAL NOT NULL,
    "farmer_id" INTEGER NOT NULL,
    "crop" TEXT NOT NULL,
    "input_area" DECIMAL(8,2) NOT NULL,
    "unit" "AreaUnit" NOT NULL,
    "acres_per_unit" DECIMAL(8,4) NOT NULL,
    "area_acres" DECIMAL(8,2) NOT NULL,

    CONSTRAINT "fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "meter_hours" DECIMAL(9,2),

    CONSTRAINT "equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resources" (
    "id" SERIAL NOT NULL,
    "kind" "ResourceKind" NOT NULL,
    "equipment_id" INTEGER,
    "operator_id" INTEGER,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" SERIAL NOT NULL,
    "field_id" INTEGER NOT NULL,
    "service" "Service" NOT NULL,
    "requested_date" DATE NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL,
    "rate" DECIMAL(10,2) NOT NULL,
    "basis" "Basis" NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'QUEUED',
    "start_at" TIMESTAMPTZ(3),
    "end_at" TIMESTAMPTZ(3),

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "slots" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "resource_id" INTEGER NOT NULL,
    "busy_from" TIMESTAMPTZ(3) NOT NULL,
    "busy_until" TIMESTAMPTZ(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'RUNNING',
    "version" INTEGER NOT NULL DEFAULT 1,
    "meter_start" DECIMAL(9,2) NOT NULL,
    "meter_end" DECIMAL(9,2),
    "idle_hours" DECIMAL(9,2),
    "idle_reason" TEXT,
    "approved_idle_hours" DECIMAL(9,2),
    "actual_acres" DECIMAL(8,2),
    "note" TEXT,
    "photo_id" INTEGER,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_by" INTEGER NOT NULL,
    "finished_at" TIMESTAMPTZ(3),
    "finished_by" INTEGER,
    "disputed_at" TIMESTAMPTZ(3),
    "disputed_by" INTEGER,
    "dispute_reason" TEXT,
    "approved_at" TIMESTAMPTZ(3),
    "approved_by" INTEGER,
    "approval_basis" "ApprovalBasis",
    "farmer_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "resolution_reason" TEXT,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_photos" (
    "id" SERIAL NOT NULL,
    "job_id" INTEGER NOT NULL,
    "filename" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "uploaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploaded_by" INTEGER NOT NULL,

    CONSTRAINT "job_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operator_leaves" (
    "id" SERIAL NOT NULL,
    "operator_id" INTEGER NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),
    "decided_by" INTEGER,

    CONSTRAINT "operator_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "user_id" INTEGER NOT NULL,
    "route" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "response" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("user_id","route","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "farmers_phone_key" ON "farmers"("phone");

-- CreateIndex
CREATE INDEX "fields_farmer_id_idx" ON "fields"("farmer_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_code_key" ON "equipment"("code");

-- CreateIndex
CREATE UNIQUE INDEX "resources_equipment_id_key" ON "resources"("equipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "resources_operator_id_key" ON "resources"("operator_id");

-- CreateIndex
CREATE INDEX "bookings_received_at_id_idx" ON "bookings"("received_at", "id");

-- CreateIndex
CREATE INDEX "slots_booking_id_idx" ON "slots"("booking_id");

-- CreateIndex
CREATE INDEX "slots_resource_id_busy_from_idx" ON "slots"("resource_id", "busy_from");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_booking_id_key" ON "jobs"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_photo_id_key" ON "jobs"("photo_id");

-- CreateIndex
CREATE INDEX "jobs_equipment_id_idx" ON "jobs"("equipment_id");

-- CreateIndex
CREATE INDEX "job_photos_job_id_idx" ON "job_photos"("job_id");

-- CreateIndex
CREATE INDEX "operator_leaves_operator_id_from_date_idx" ON "operator_leaves"("operator_id", "from_date");

-- AddForeignKey
ALTER TABLE "fields" ADD CONSTRAINT "fields_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "slots" ADD CONSTRAINT "slots_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "slots" ADD CONSTRAINT "slots_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "job_photos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_started_by_fkey" FOREIGN KEY ("started_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_finished_by_fkey" FOREIGN KEY ("finished_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_disputed_by_fkey" FOREIGN KEY ("disputed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_photos" ADD CONSTRAINT "job_photos_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_photos" ADD CONSTRAINT "job_photos_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operator_leaves" ADD CONSTRAINT "operator_leaves_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operator_leaves" ADD CONSTRAINT "operator_leaves_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rules Prisma cannot express
ALTER TABLE "resources" ADD CONSTRAINT "resources_one_target" CHECK (
  ("kind" = 'OPERATOR' AND "operator_id" IS NOT NULL AND "equipment_id" IS NULL) OR
  ("kind" <> 'OPERATOR' AND "operator_id" IS NULL AND "equipment_id" IS NOT NULL));
ALTER TABLE "slots" ADD CONSTRAINT "slots_order" CHECK ("busy_from" < "busy_until");
ALTER TABLE "operator_leaves" ADD CONSTRAINT "operator_leaves_order" CHECK ("from_date" <= "to_date");
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_measurements" CHECK (
  "meter_start" >= 0 AND "meter_end" >= "meter_start" AND "actual_acres" >= 0
  AND "idle_hours" BETWEEN 0 AND "meter_end" - "meter_start"
  AND "approved_idle_hours" BETWEEN 0 AND "meter_end" - "meter_start");
-- Billable work always has its readings, a photo and a recorded approval
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_finished" CHECK ("status" = 'RUNNING' OR
  ("meter_end" IS NOT NULL AND "idle_hours" IS NOT NULL AND "actual_acres" IS NOT NULL AND "photo_id" IS NOT NULL));
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_approved" CHECK ("status" NOT IN ('APPROVED', 'INVOICED') OR
  ("approved_at" IS NOT NULL AND "approved_by" IS NOT NULL AND "approved_idle_hours" IS NOT NULL AND "approval_basis" IS NOT NULL
   AND "farmer_confirmed" = ("approval_basis" = 'FARMER')
   AND ("approval_basis" = 'FARMER' OR "resolution_reason" IS NOT NULL)));
-- A machine does one job at a time
CREATE UNIQUE INDEX "jobs_one_running_per_machine" ON "jobs"("equipment_id") WHERE "status" = 'RUNNING';
