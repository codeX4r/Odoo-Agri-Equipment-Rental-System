-- CreateEnum
CREATE TYPE "ToolKind" AS ENUM ('BATTERY_SPRAYER', 'WATER_PUMP');

-- CreateEnum
CREATE TYPE "FollowUpStatus" AS ENUM ('OPEN', 'CALLBACK', 'BOOKED', 'DECLINED');

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "payout_id" INTEGER;

-- AlterTable
ALTER TABLE "requests" ADD COLUMN     "field_id" INTEGER;

-- CreateTable
CREATE TABLE "settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "tool_day_rate" DECIMAL(8,2) NOT NULL,
    "tool_late_rate" DECIMAL(8,2) NOT NULL,
    "tool_deposit" DECIMAL(8,2) NOT NULL,
    "operator_wage" DECIMAL(8,2) NOT NULL,
    "work_day_hours" INTEGER NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tools" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "ToolKind" NOT NULL,
    "in_repair" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "tools_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tool_loans" (
    "id" SERIAL NOT NULL,
    "tool_id" INTEGER NOT NULL,
    "farmer_id" INTEGER NOT NULL,
    "request_id" INTEGER,
    "out_on" DATE NOT NULL,
    "due_on" DATE NOT NULL,
    "condition_out" TEXT NOT NULL,
    "day_rate" DECIMAL(8,2) NOT NULL,
    "late_rate" DECIMAL(8,2) NOT NULL,
    "deposit" DECIMAL(8,2) NOT NULL,
    "given_by" INTEGER NOT NULL,
    "returned_at" TIMESTAMPTZ(3),
    "condition_in" TEXT,
    "hire" DECIMAL(10,2),
    "late_charge" DECIMAL(10,2),
    "damage" DECIMAL(10,2),
    "refund" DECIMAL(10,2),
    "collected" DECIMAL(10,2),
    "method" "PaymentMethod",
    "taken_by" INTEGER,

    CONSTRAINT "tool_loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_ups" (
    "id" SERIAL NOT NULL,
    "harvest_id" INTEGER NOT NULL,
    "reaper_id" INTEGER,
    "status" "FollowUpStatus" NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payouts" (
    "id" SERIAL NOT NULL,
    "operator_id" INTEGER NOT NULL,
    "hours" DECIMAL(9,2) NOT NULL,
    "wage" DECIMAL(8,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paid_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_by" INTEGER NOT NULL,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tools_code_key" ON "tools"("code");

-- CreateIndex
CREATE INDEX "tool_loans_farmer_id_idx" ON "tool_loans"("farmer_id");

-- CreateIndex
CREATE INDEX "tool_loans_returned_at_idx" ON "tool_loans"("returned_at");

-- CreateIndex
CREATE UNIQUE INDEX "follow_ups_harvest_id_key" ON "follow_ups"("harvest_id");

-- CreateIndex
CREATE UNIQUE INDEX "follow_ups_reaper_id_key" ON "follow_ups"("reaper_id");

-- CreateIndex
CREATE INDEX "payouts_operator_id_idx" ON "payouts"("operator_id");

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_tool_id_fkey" FOREIGN KEY ("tool_id") REFERENCES "tools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_given_by_fkey" FOREIGN KEY ("given_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_taken_by_fkey" FOREIGN KEY ("taken_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_harvest_id_fkey" FOREIGN KEY ("harvest_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_reaper_id_fkey" FOREIGN KEY ("reaper_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_paid_by_fkey" FOREIGN KEY ("paid_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules Prisma cannot express.
CREATE UNIQUE INDEX "tool_loans_one_open_per_tool" ON "tool_loans"("tool_id") WHERE "returned_at" IS NULL;
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_dates" CHECK ("out_on" < "due_on");
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_returned" CHECK ("returned_at" IS NULL OR
  ("condition_in" IS NOT NULL AND "hire" >= 0 AND "late_charge" >= 0 AND "damage" >= 0 AND "refund" >= 0 AND "collected" >= 0 AND "method" IS NOT NULL AND "taken_by" IS NOT NULL));
ALTER TABLE "settings" ADD CONSTRAINT "settings_one_row" CHECK ("id" = 1 AND "work_day_hours" BETWEEN 1 AND 24);

-- The tool price and deposit come from the brief. The late rate, the wage and the working day are samples.
INSERT INTO "settings" ("id", "tool_day_rate", "tool_late_rate", "tool_deposit", "operator_wage", "work_day_hours") VALUES (1, 300, 300, 1000, 120, 8);

-- Harvests finished before this change need a follow-up too.
INSERT INTO "follow_ups" ("harvest_id") SELECT "id" FROM "bookings" WHERE "service" = 'HARVESTER' AND "status" = 'COMPLETED';
