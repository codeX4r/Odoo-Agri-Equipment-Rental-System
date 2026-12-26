-- Two days in all after a hire: one to bring the machine back and one for maintenance.
ALTER TABLE "settings" ALTER COLUMN "release_days" SET DEFAULT 1, ALTER COLUMN "maintenance_days" SET DEFAULT 1;
UPDATE "settings" SET "release_days" = 1, "maintenance_days" = 1 WHERE "release_days" = 2 AND "maintenance_days" = 2;
