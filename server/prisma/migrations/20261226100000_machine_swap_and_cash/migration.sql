-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "earlier_hours" DECIMAL(9,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "handover_id" INTEGER;

-- CreateTable
CREATE TABLE "job_parts" (
    "id" SERIAL NOT NULL,
    "job_id" INTEGER NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "meter_start" DECIMAL(9,2) NOT NULL,
    "meter_end" DECIMAL(9,2) NOT NULL,

    CONSTRAINT "job_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_handovers" (
    "id" SERIAL NOT NULL,
    "operator_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_by" INTEGER NOT NULL,

    CONSTRAINT "cash_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_parts_job_id_idx" ON "job_parts"("job_id");

-- CreateIndex
CREATE INDEX "job_parts_equipment_id_idx" ON "job_parts"("equipment_id");

-- CreateIndex
CREATE INDEX "cash_handovers_operator_id_idx" ON "cash_handovers"("operator_id");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "cash_handovers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_parts" ADD CONSTRAINT "job_parts_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_parts" ADD CONSTRAINT "job_parts_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_received_by_fkey" FOREIGN KEY ("received_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules Prisma cannot express.
ALTER TABLE "job_parts" ADD CONSTRAINT "job_parts_order" CHECK ("meter_start" >= 0 AND "meter_end" >= "meter_start");
ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_positive" CHECK ("amount" > 0);
-- Lost time is measured against all hours of the job, also those on a machine that was replaced.
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_measurements";
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_measurements" CHECK (
  "meter_start" >= 0 AND "meter_end" >= "meter_start" AND "actual_acres" >= 0 AND "earlier_hours" >= 0
  AND "idle_hours" BETWEEN 0 AND "meter_end" - "meter_start" + "earlier_hours"
  AND "approved_idle_hours" BETWEEN 0 AND "meter_end" - "meter_start" + "earlier_hours");
