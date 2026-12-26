-- CreateTable
CREATE TABLE "invoice_tools" (
    "id" SERIAL NOT NULL,
    "invoice_id" INTEGER NOT NULL,
    "tool_loan_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "invoice_tools_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invoice_tools_invoice_id_idx" ON "invoice_tools"("invoice_id");

-- CreateIndex
CREATE INDEX "invoice_tools_tool_loan_id_idx" ON "invoice_tools"("tool_loan_id");

-- AddForeignKey
ALTER TABLE "invoice_tools" ADD CONSTRAINT "invoice_tools_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_tools" ADD CONSTRAINT "invoice_tools_tool_loan_id_fkey" FOREIGN KEY ("tool_loan_id") REFERENCES "tool_loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules Prisma cannot express.
CREATE UNIQUE INDEX "invoice_tools_one_active_per_loan" ON "invoice_tools"("tool_loan_id") WHERE "active";
ALTER TABLE "invoice_tools" ADD CONSTRAINT "invoice_tools_positive" CHECK ("amount" > 0);

-- Tools that came back before this change were paid at once. Each gets a paid bill, so the money is counted in one place.
DO $$
DECLARE loan RECORD; bill INTEGER;
BEGIN
  FOR loan IN SELECT * FROM "tool_loans" WHERE "returned_at" IS NOT NULL AND "collected" > 0 ORDER BY "id" LOOP
    INSERT INTO "invoices" ("farmer_id", "total", "paid", "created_at") VALUES (loan."farmer_id", loan."collected", loan."collected", loan."returned_at") RETURNING "id" INTO bill;
    INSERT INTO "invoice_tools" ("invoice_id", "tool_loan_id", "amount") VALUES (bill, loan."id", loan."collected");
    INSERT INTO "payments" ("invoice_id", "amount", "method", "reference", "received_at", "received_by")
      VALUES (bill, loan."collected", loan."method", CASE WHEN loan."method" = 'UPI' THEN 'TOOL-' || loan."id" END, loan."returned_at", loan."taken_by");
  END LOOP;
END $$;

-- How it was paid is on the bill now.
ALTER TABLE "tool_loans" DROP CONSTRAINT "tool_loans_returned";
ALTER TABLE "tool_loans" DROP COLUMN "method";
ALTER TABLE "tool_loans" ADD CONSTRAINT "tool_loans_returned" CHECK ("returned_at" IS NULL OR
  ("condition_in" IS NOT NULL AND "hire" >= 0 AND "late_charge" >= 0 AND "damage" >= 0 AND "refund" >= 0 AND "collected" >= 0 AND "taken_by" IS NOT NULL));
