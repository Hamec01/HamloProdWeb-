BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE orders ADD COLUMN amount_minor INTEGER;
ALTER TABLE orders DROP CONSTRAINT orders_buyer_email_chk;
ALTER TABLE orders ADD CONSTRAINT orders_buyer_email_chk CHECK (char_length(buyer_email) > 0 OR (provider = 'contact' AND amount_minor IS NOT NULL));
-- Standalone manual contacts may have no email. Public checkout validates email.
ALTER TABLE contracts DROP CONSTRAINT contracts_buyer_email_chk;
ALTER TABLE orders DROP CONSTRAINT orders_currency_chk;
ALTER TABLE orders ADD CONSTRAINT orders_currency_chk CHECK (currency IN ('USD','RUB','EUR'));
ALTER TABLE orders ADD CONSTRAINT orders_amount_minor_chk CHECK (amount_minor IS NULL OR amount_minor BETWEEN 0 AND 100000000);
ALTER TABLE beat_purchases ADD COLUMN amount_minor INTEGER;
ALTER TABLE beat_purchases ADD COLUMN currency TEXT;
CREATE TABLE buyer_contacts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), import_key TEXT UNIQUE, email CITEXT UNIQUE,
 full_name TEXT NOT NULL, stage_name TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '',
 city TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
 user_id UUID REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
 archived_at TIMESTAMPTZ(6), created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);
CREATE INDEX buyer_contacts_user_id_idx ON buyer_contacts(user_id);
CREATE TABLE admin_contract_drafts (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), version INTEGER NOT NULL DEFAULT 1,
 state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','activated')),
 payload JSONB NOT NULL, seller_snapshot JSONB NOT NULL,
 contact_id UUID REFERENCES buyer_contacts(id) ON DELETE SET NULL ON UPDATE CASCADE,
 created_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 order_id UUID UNIQUE REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
 CHECK (version > 0), CHECK ((state='draft' AND order_id IS NULL) OR (state='activated' AND order_id IS NOT NULL))
);
CREATE INDEX admin_contract_drafts_state_updated_at_idx ON admin_contract_drafts(state, updated_at);
COMMIT;
