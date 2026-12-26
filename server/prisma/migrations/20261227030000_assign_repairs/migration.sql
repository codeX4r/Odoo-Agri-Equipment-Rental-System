-- An operator's report waits for the manager, who gives it to one mechanic. The booking tells where the machine is.
ALTER TABLE "maintenance_tickets" ADD COLUMN "assigned_to_id" INTEGER, ADD COLUMN "assigned_at" TIMESTAMPTZ(3), ADD COLUMN "booking_id" INTEGER, ADD COLUMN "contact_phone" TEXT;
ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "maintenance_tickets_assigned_to_id_id_idx" ON "maintenance_tickets"("assigned_to_id", "id");

-- Earlier repairs belong to the mechanic who worked on them last. A report nobody took yet waits for the manager.
UPDATE "maintenance_tickets" t SET "assigned_to_id" = e."mechanic_id", "assigned_at" = e."created_at"
FROM (
  SELECT DISTINCT ON (e."ticket_id") e."ticket_id", e."mechanic_id", e."created_at"
  FROM "maintenance_events" e JOIN "users" u ON u."id" = e."mechanic_id" AND u."role" = 'MECHANIC'
  ORDER BY e."ticket_id", e."id" DESC
) e WHERE e."ticket_id" = t."id";
