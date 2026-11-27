BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
CREATE TABLE beat_ru_payment_links (
 beat_id UUID PRIMARY KEY REFERENCES beats(id) ON DELETE CASCADE ON UPDATE CASCADE,
 url TEXT NOT NULL CHECK (length(url) BETWEEN 1 AND 4000),
 updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);
CREATE TABLE ru_payment_attempts (
 order_id UUID PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE ON UPDATE CASCADE,
 url TEXT NOT NULL CHECK (length(url) BETWEEN 1 AND 4000),
 opened_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
 last_opened_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
 open_count INTEGER NOT NULL DEFAULT 1 CHECK (open_count > 0)
);
COMMIT;
