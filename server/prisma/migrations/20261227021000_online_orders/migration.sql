-- What a farmer started to pay online. The bill and the amount are fixed here, so the browser cannot change them.
CREATE TABLE "online_orders" (
    "id" TEXT NOT NULL,
    "invoice_id" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(3),

    CONSTRAINT "online_orders_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "online_orders_invoice_id_idx" ON "online_orders"("invoice_id");
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Every payment except cash has its number.
ALTER TABLE "payments" DROP CONSTRAINT "payments_reference";
ALTER TABLE "payments" ADD CONSTRAINT "payments_reference" CHECK (("method" = 'CASH') = ("reference" IS NULL));
