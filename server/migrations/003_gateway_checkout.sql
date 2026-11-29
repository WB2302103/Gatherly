ALTER TABLE payments
    DROP CONSTRAINT payments_provider_check,
    ADD CONSTRAINT payments_provider_check
        CHECK (provider IN ('simulated', 'sslcommerz', 'hitpay'));

ALTER TABLE payments
    ADD COLUMN base_amount numeric(10, 2),
    ADD COLUMN base_currency char(3),
    ADD COLUMN exchange_rate numeric(18, 8) NOT NULL DEFAULT 1,
    ADD COLUMN provider_request_id text,
    ADD COLUMN checkout_url text;

UPDATE payments
SET base_amount = amount,
    base_currency = currency;

ALTER TABLE payments
    ALTER COLUMN base_amount SET NOT NULL,
    ALTER COLUMN base_currency SET NOT NULL;

CREATE UNIQUE INDEX payments_provider_request_id_idx
    ON payments (provider, provider_request_id)
    WHERE provider_request_id IS NOT NULL;
