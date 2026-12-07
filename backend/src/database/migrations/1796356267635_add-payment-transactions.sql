-- Up Migration
CREATE TABLE "payment_transactions" (
    id uuid PRIMARY KEY,
    payment_id uuid NOT NULL REFERENCES payments (id),
    gateway_name varchar NOT NULL,
    transaction_code varchar NOT NULL,
    amount numeric(12,2) NOT NULL,
    status varchar NOT NULL,
    raw_response jsonb NOT NULL,
    created_at timestamp NOT NULL DEFAULT now(),
    CONSTRAINT payment_transactions_gateway_code_key UNIQUE (gateway_name, transaction_code)
);
CREATE INDEX ON "payment_transactions" (payment_id);

-- Down Migration
DROP TABLE "payment_transactions";