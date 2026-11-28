-- Persist the gateway environment so a later switch to Live cannot turn an old
-- test payment into a real sale or entitlement.
ALTER TABLE "paypal_payments" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'live';
ALTER TABLE "paypal_payments" ADD CONSTRAINT "paypal_payment_mode" CHECK ("mode" IN ('live','sandbox'));
