-- CreateTable
CREATE TABLE "paypal_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "product" TEXT NOT NULL,
    "order_id" UUID,
    "email" TEXT,
    "amount_minor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'created',
    "access_hash" TEXT NOT NULL,
    "paypal_order_id" TEXT,
    "capture_id" TEXT,
    "approval_url" TEXT,
    "license_key_id" UUID,
    "created_key" BOOLEAN NOT NULL DEFAULT false,
    "emailed_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6),
    "refunded_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paypal_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "paypal_payments_order_id_key" ON "paypal_payments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "paypal_payments_paypal_order_id_key" ON "paypal_payments"("paypal_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "paypal_payments_capture_id_key" ON "paypal_payments"("capture_id");

-- CreateIndex
CREATE INDEX "paypal_payments_status_created_at_idx" ON "paypal_payments"("status", "created_at");

-- CreateIndex
CREATE INDEX "paypal_payments_license_key_id_idx" ON "paypal_payments"("license_key_id");

-- AddForeignKey
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payments_license_key_id_fkey" FOREIGN KEY ("license_key_id") REFERENCES "hpdg_license_keys"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Preserve payment invariants even if a future caller bypasses application validation.
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payment_amount_positive" CHECK (amount_minor > 0);
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payment_product" CHECK (product IN ('beat','hpdg','tip'));
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payment_currency" CHECK (currency IN ('USD','EUR'));
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payment_status" CHECK (status IN ('created','capturing','completed','expired','refunded','conflict'));
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payment_beat_order" CHECK ((product = 'beat') = (order_id IS NOT NULL));
