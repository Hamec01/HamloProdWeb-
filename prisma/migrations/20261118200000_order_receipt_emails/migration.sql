SET lock_timeout = '5s';
SET statement_timeout = '30s';
CREATE TABLE "order_receipt_emails" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "dedupe_key" TEXT NOT NULL UNIQUE,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'sending', 'sent', 'failed')),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "claimed_at" TIMESTAMPTZ(6),
  "first_attempt_at" TIMESTAMPTZ(6),
  "sent_at" TIMESTAMPTZ(6),
  "provider_id" TEXT,
  "error_code" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "order_receipt_emails_order_id_created_at_idx" ON "order_receipt_emails"("order_id", "created_at");
CREATE INDEX "order_receipt_emails_status_created_at_idx" ON "order_receipt_emails"("status", "created_at");
