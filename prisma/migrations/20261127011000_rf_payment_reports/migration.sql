BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE ru_payment_attempts ADD COLUMN reported_paid_at TIMESTAMPTZ(6);
COMMIT;
