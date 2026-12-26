-- AlterTable
ALTER TABLE "bookings" ADD COLUMN "acres" DECIMAL(8,2),
ADD COLUMN "continues_id" INTEGER,
ADD COLUMN "travel_minutes" INTEGER;

-- AlterTable
ALTER TABLE "slots" ADD COLUMN "released" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "requests" ADD COLUMN "external_id" TEXT,
ADD COLUMN "voice_key" TEXT,
ADD COLUMN "voice_type" TEXT;

-- AlterTable
ALTER TABLE "notices" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "tried_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "village_drives" (
    "from_key" TEXT NOT NULL,
    "to_key" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,

    CONSTRAINT "village_drives_pkey" PRIMARY KEY ("from_key","to_key")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "endpoint" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("endpoint")
);

-- CreateIndex
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_continues_id_key" ON "bookings"("continues_id");

-- CreateIndex
CREATE UNIQUE INDEX "requests_external_id_key" ON "requests"("external_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_continues_id_fkey" FOREIGN KEY ("continues_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rules Prisma cannot express.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_values" CHECK ("acres" > 0 AND "travel_minutes" BETWEEN 0 AND 240);
ALTER TABLE "village_drives" ADD CONSTRAINT "village_drives_values" CHECK ("from_key" < "to_key" AND "minutes" BETWEEN 0 AND 240);

-- The drive was only kept inside the reserved time until now.
UPDATE "bookings" b SET "travel_minutes" = LEAST(240, GREATEST(0, ROUND(EXTRACT(EPOCH FROM b."start_at" - s."busy_from") / 60)))
  FROM "slots" s JOIN "resources" r ON r."id" = s."resource_id"
  WHERE s."booking_id" = b."id" AND s."active" AND r."kind" = 'OPERATOR' AND b."start_at" IS NOT NULL;

-- Finished work no longer holds its machines, so the same machine can be promised again from that moment.
UPDATE "slots" s SET "released" = true FROM "bookings" b WHERE b."id" = s."booking_id" AND b."status" = 'COMPLETED';
ALTER TABLE "slots" DROP CONSTRAINT "slots_no_overlap";
ALTER TABLE "slots" ADD CONSTRAINT "slots_no_overlap" EXCLUDE USING gist (
  int4range("resource_id", "resource_id", '[]') WITH &&,
  tstzrange("busy_from", "busy_until") WITH &&
) WHERE ("active" AND NOT "released");

-- Work that was stopped before anything was done has its readings but no photo.
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_finished";
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_finished" CHECK ("status" = 'RUNNING' OR
  ("meter_end" IS NOT NULL AND "idle_hours" IS NOT NULL AND "actual_acres" IS NOT NULL AND ("photo_id" IS NOT NULL OR ("status" = 'STOPPED' AND "actual_acres" = 0))));
