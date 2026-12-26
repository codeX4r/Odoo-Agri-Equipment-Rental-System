-- CreateEnum
CREATE TYPE "SubsidyStage" AS ENUM ('APPLIED', 'PAPERS_CHECKED', 'INSPECTED', 'APPROVED', 'RECEIVED', 'REJECTED');

-- AlterTable
ALTER TABLE "fields" ADD COLUMN     "name" TEXT;

-- CreateTable
CREATE TABLE "villages" (
    "key" TEXT NOT NULL,
    "travel_minutes" INTEGER NOT NULL,

    CONSTRAINT "villages_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "loans" (
    "id" SERIAL NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "bank" TEXT NOT NULL,
    "emi" DECIMAL(12,2) NOT NULL,
    "due_day" INTEGER NOT NULL,
    "next_due" DATE NOT NULL,
    "left" INTEGER NOT NULL,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loan_payments" (
    "id" SERIAL NOT NULL,
    "loan_id" INTEGER NOT NULL,
    "due_on" DATE NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paid_on" DATE NOT NULL,
    "recorded_by" INTEGER NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "loan_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subsidies" (
    "id" SERIAL NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "price" DECIMAL(14,2) NOT NULL,
    "percent" DECIMAL(5,2) NOT NULL,
    "stage" "SubsidyStage" NOT NULL DEFAULT 'APPLIED',
    "received" DECIMAL(14,2),

    CONSTRAINT "subsidies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subsidy_steps" (
    "id" SERIAL NOT NULL,
    "subsidy_id" INTEGER NOT NULL,
    "stage" "SubsidyStage" NOT NULL,
    "done_on" DATE NOT NULL,
    "note" TEXT,
    "user_id" INTEGER NOT NULL,

    CONSTRAINT "subsidy_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "loans_equipment_id_idx" ON "loans"("equipment_id");

-- CreateIndex
CREATE INDEX "loan_payments_loan_id_idx" ON "loan_payments"("loan_id");

-- CreateIndex
CREATE INDEX "loan_payments_paid_on_idx" ON "loan_payments"("paid_on");

-- CreateIndex
CREATE UNIQUE INDEX "subsidies_equipment_id_key" ON "subsidies"("equipment_id");

-- CreateIndex
CREATE INDEX "subsidy_steps_subsidy_id_idx" ON "subsidy_steps"("subsidy_id");

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_payments" ADD CONSTRAINT "loan_payments_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_payments" ADD CONSTRAINT "loan_payments_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subsidies" ADD CONSTRAINT "subsidies_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subsidy_steps" ADD CONSTRAINT "subsidy_steps_subsidy_id_fkey" FOREIGN KEY ("subsidy_id") REFERENCES "subsidies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subsidy_steps" ADD CONSTRAINT "subsidy_steps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules Prisma cannot express.
ALTER TABLE "villages" ADD CONSTRAINT "villages_minutes" CHECK ("travel_minutes" BETWEEN 0 AND 240);
ALTER TABLE "loans" ADD CONSTRAINT "loans_values" CHECK ("emi" > 0 AND "left" >= 0 AND "due_day" BETWEEN 1 AND 31);
CREATE UNIQUE INDEX "loan_payments_one_per_due" ON "loan_payments"("loan_id", "due_on") WHERE "cancelled_at" IS NULL;
ALTER TABLE "subsidies" ADD CONSTRAINT "subsidies_values" CHECK ("price" > 0 AND "percent" > 0 AND "percent" <= 100 AND ("stage" = 'RECEIVED') = ("received" IS NOT NULL));
