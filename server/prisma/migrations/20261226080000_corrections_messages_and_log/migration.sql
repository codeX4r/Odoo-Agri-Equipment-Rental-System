-- CreateEnum
CREATE TYPE "NoticeKind" AS ENUM ('QUEUED', 'CONFIRMED', 'RAIN', 'BREAKDOWN', 'CANCELLED', 'BILL', 'REMINDER');

-- DropIndex
DROP INDEX "payments_reference_key";

-- AlterTable
ALTER TABLE "fuel_fills" ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "cancelled_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "invoice_lines" DROP CONSTRAINT "invoice_lines_pkey",
ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "id" SERIAL NOT NULL,
ADD CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "cancelled_at" TIMESTAMPTZ(3),
ADD COLUMN     "note" TEXT,
ADD COLUMN     "old_due" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "cancelled_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "harvester_litres" DECIMAL(5,2) NOT NULL DEFAULT 12,
ADD COLUMN     "straw_reaper_litres" DECIMAL(5,2) NOT NULL DEFAULT 6,
ADD COLUMN     "tractor_litres" DECIMAL(5,2) NOT NULL DEFAULT 6;

-- CreateTable
CREATE TABLE "activities" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "record_id" INTEGER,
    "detail" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notices" (
    "id" SERIAL NOT NULL,
    "kind" "NoticeKind" NOT NULL,
    "farmer_id" INTEGER NOT NULL,
    "booking_id" INTEGER,
    "invoice_id" INTEGER,
    "was_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(3),
    "sent_by" INTEGER,

    CONSTRAINT "notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activities_user_id_id_idx" ON "activities"("user_id", "id");

-- CreateIndex
CREATE INDEX "notices_sent_at_id_idx" ON "notices"("sent_at", "id");

-- CreateIndex
CREATE INDEX "invoice_lines_job_id_idx" ON "invoice_lines"("job_id");

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notices" ADD CONSTRAINT "notices_sent_by_fkey" FOREIGN KEY ("sent_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The defaults only filled the existing row. They are samples until the owner sets them.
ALTER TABLE "settings" ALTER COLUMN "tractor_litres" DROP DEFAULT, ALTER COLUMN "harvester_litres" DROP DEFAULT, ALTER COLUMN "straw_reaper_litres" DROP DEFAULT;

-- Rules Prisma cannot express.
CREATE UNIQUE INDEX "invoice_lines_one_active_per_job" ON "invoice_lines"("job_id") WHERE "active";
CREATE UNIQUE INDEX "payments_one_active_reference" ON "payments"("reference") WHERE "cancelled_at" IS NULL;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_cancelled" CHECK ("cancelled_at" IS NULL OR ("paid" = 0 AND "cancel_reason" IS NOT NULL));
ALTER TABLE "notices" ADD CONSTRAINT "notices_about_one" CHECK (("booking_id" IS NULL) <> ("invoice_id" IS NULL));
