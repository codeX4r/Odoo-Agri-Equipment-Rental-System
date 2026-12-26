-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('reported', 'in_repair', 'waiting_for_part', 'fixed');

-- CreateEnum
CREATE TYPE "TicketKind" AS ENUM ('breakdown', 'service');

-- CreateTable
CREATE TABLE "service_plans" (
    "machine_code" TEXT NOT NULL,
    "machine_type" TEXT NOT NULL,
    "meter_hours" DECIMAL(10,1) NOT NULL,
    "next_service_hours" DECIMAL(10,1) NOT NULL,
    "before_season" TEXT,

    CONSTRAINT "service_plans_pkey" PRIMARY KEY ("machine_code")
);

-- CreateTable
CREATE TABLE "maintenance_tickets" (
    "id" SERIAL NOT NULL,
    "machine_code" TEXT NOT NULL,
    "kind" "TicketKind" NOT NULL,
    "status" "TicketStatus" NOT NULL,
    "issue" TEXT NOT NULL,
    "location" TEXT,
    "meter_hours" DECIMAL(10,1) NOT NULL,
    "reported_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fixed_at" TIMESTAMPTZ(3),
    "ready_at" TIMESTAMPTZ(3),
    "work_done" TEXT,
    "hours_spent" DECIMAL(8,2),
    "parts_cost" DECIMAL(22,2) NOT NULL DEFAULT 0,

    CONSTRAINT "maintenance_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_events" (
    "id" SERIAL NOT NULL,
    "ticket_id" INTEGER NOT NULL,
    "mechanic_id" INTEGER NOT NULL,
    "status" "TicketStatus" NOT NULL,
    "needed_part_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spare_parts" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "fits" TEXT NOT NULL,
    "stock" INTEGER NOT NULL,
    "minimum" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "spare_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "part_usage" (
    "ticket_id" INTEGER NOT NULL,
    "part_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "part_usage_pkey" PRIMARY KEY ("ticket_id","part_id")
);

-- CreateTable
CREATE TABLE "mechanic_requests" (
    "mechanic_id" INTEGER NOT NULL,
    "route" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "response" JSONB,

    CONSTRAINT "mechanic_requests_pkey" PRIMARY KEY ("mechanic_id","route","key")
);

-- CreateIndex
CREATE INDEX "maintenance_tickets_machine_code_id_idx" ON "maintenance_tickets"("machine_code", "id");

-- CreateIndex
CREATE INDEX "maintenance_tickets_status_id_idx" ON "maintenance_tickets"("status", "id");

-- CreateIndex
CREATE INDEX "maintenance_events_ticket_id_id_idx" ON "maintenance_events"("ticket_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "spare_parts_name_fits_key" ON "spare_parts"("name", "fits");

-- AddForeignKey
ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_machine_code_fkey" FOREIGN KEY ("machine_code") REFERENCES "service_plans"("machine_code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_mechanic_id_fkey" FOREIGN KEY ("mechanic_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_usage" ADD CONSTRAINT "part_usage_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_usage" ADD CONSTRAINT "part_usage_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "spare_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX one_open_ticket ON maintenance_tickets(machine_code) WHERE status <> 'fixed';
ALTER TABLE maintenance_events ADD CONSTRAINT maintenance_events_needed_part_id_fkey FOREIGN KEY (needed_part_id) REFERENCES spare_parts(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE spare_parts ADD CHECK (stock >= 0 AND minimum >= 0 AND unit_price >= 0);
ALTER TABLE part_usage ADD CHECK (quantity > 0 AND unit_price >= 0);
ALTER TABLE service_plans ADD CHECK (meter_hours >= 0 AND next_service_hours > 0);
