-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "discount_percent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "units" INTEGER;

-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "acre_discount_from" DECIMAL(6,2) NOT NULL DEFAULT 3,
ADD COLUMN     "acre_discount_percent" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "maintenance_days" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "release_days" INTEGER NOT NULL DEFAULT 2;

-- AlterTable
ALTER TABLE "slots" ADD COLUMN     "ready_at" TIMESTAMPTZ(3),
ADD COLUMN     "return_until" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "other_rates" (
    "service" "Service" NOT NULL,
    "basis" "Basis" NOT NULL,
    "rate" DECIMAL(10,2) NOT NULL,
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "other_rates_pkey" PRIMARY KEY ("service","basis")
);

-- Rules Prisma cannot express.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_units" CHECK (("basis" IN ('WEEK', 'MONTH')) = ("units" IS NOT NULL) AND "units" > 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_discount" CHECK ("discount_percent" BETWEEN 0 AND 90);
ALTER TABLE "settings" ADD CONSTRAINT "settings_booking_types" CHECK ("acre_discount_from" > 0 AND "acre_discount_percent" BETWEEN 0 AND 90 AND "release_days" BETWEEN 0 AND 30 AND "maintenance_days" BETWEEN 0 AND 30);
ALTER TABLE "slots" ADD CONSTRAINT "slots_ready" CHECK (("ready_at" IS NULL) = ("return_until" IS NULL) AND "return_until" <= "ready_at");
ALTER TABLE "other_rates" ADD CONSTRAINT "other_rates_positive" CHECK ("rate" > 0);

-- Sample prices until the owner confirms them. The usual price of each service stays in service_rates.
INSERT INTO "other_rates" ("service", "basis", "rate", "updated_at") VALUES
  ('ROTAVATOR', 'ACRE', 1000, now()), ('ROTAVATOR', 'WEEK', 40000, now()), ('ROTAVATOR', 'MONTH', 140000, now()),
  ('SEED_DRILL', 'HOUR', 900, now()), ('SEED_DRILL', 'WEEK', 36000, now()), ('SEED_DRILL', 'MONTH', 126000, now()),
  ('HARVESTER', 'HOUR', 4000, now()), ('HARVESTER', 'WEEK', 160000, now()), ('HARVESTER', 'MONTH', 560000, now()),
  ('STRAW_REAPER', 'HOUR', 800, now()), ('STRAW_REAPER', 'WEEK', 32000, now()), ('STRAW_REAPER', 'MONTH', 112000, now());
