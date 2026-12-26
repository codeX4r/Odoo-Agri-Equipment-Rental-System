-- Time a running job stood still. The engine is off meanwhile, so these hours are on the clock and not on the meter.
CREATE TYPE "PauseReason" AS ENUM ('RAIN', 'WET_FIELD', 'FUEL', 'WAITING', 'OTHER', 'BREAKDOWN');
CREATE TABLE "job_pauses" (
  "id" SERIAL PRIMARY KEY,
  "job_id" INTEGER NOT NULL REFERENCES "jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reason" "PauseReason" NOT NULL,
  "note" TEXT,
  "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "started_by" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "ended_at" TIMESTAMPTZ(3),
  "ended_by" INTEGER REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "hours" DECIMAL(7,2),
  CONSTRAINT "job_pauses_ended" CHECK (("ended_at" IS NULL) = ("hours" IS NULL) AND ("ended_at" IS NULL) = ("ended_by" IS NULL)),
  CONSTRAINT "job_pauses_hours" CHECK ("hours" >= 0)
);
CREATE INDEX "job_pauses_job_id_id_idx" ON "job_pauses"("job_id", "id");
CREATE UNIQUE INDEX "job_pauses_one_open" ON "job_pauses"("job_id") WHERE "ended_at" IS NULL;
