SET lock_timeout = '5s';
SET statement_timeout = '30s';
CREATE TABLE "email_verification_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "email" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL UNIQUE,
  "ip_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "used_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "email_verification_tokens_user_id_created_at_idx" ON "email_verification_tokens"("user_id", "created_at");
CREATE INDEX "email_verification_tokens_ip_hash_created_at_idx" ON "email_verification_tokens"("ip_hash", "created_at");
CREATE INDEX "hpdg_license_keys_normalized_email_idx" ON "hpdg_license_keys" (lower(btrim("email"))) WHERE "revoked_at" IS NULL;
