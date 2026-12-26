-- CreateTable
CREATE TABLE "fuel_fills" (
    "id" SERIAL NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "job_id" INTEGER,
    "litres" DECIMAL(7,2) NOT NULL,
    "cost" DECIMAL(10,2) NOT NULL,
    "filled_at" TIMESTAMPTZ(3) NOT NULL,
    "filled_by" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fuel_fills_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fuel_fills_equipment_id_filled_at_idx" ON "fuel_fills"("equipment_id", "filled_at");

-- CreateIndex
CREATE INDEX "fuel_fills_job_id_idx" ON "fuel_fills"("job_id");

-- CreateIndex
CREATE INDEX "fuel_fills_filled_by_idx" ON "fuel_fills"("filled_by");

-- AddForeignKey
ALTER TABLE "fuel_fills" ADD CONSTRAINT "fuel_fills_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fuel_fills" ADD CONSTRAINT "fuel_fills_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fuel_fills" ADD CONSTRAINT "fuel_fills_filled_by_fkey" FOREIGN KEY ("filled_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "fuel_fills" ADD CONSTRAINT "fuel_fills_amounts" CHECK ("litres" > 0 AND "cost" > 0);
