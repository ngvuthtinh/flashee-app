-- Up Migration
CREATE TABLE "stock_receipts" (
    id uuid PRIMARY KEY,
    product_variant_id uuid NOT NULL REFERENCES product_variants (id),
    quantity int NOT NULL CHECK (quantity > 0),
    reference varchar(100) NOT NULL,
    created_by uuid NOT NULL REFERENCES users (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT stock_receipts_reference_key UNIQUE (reference)
);
CREATE INDEX ON "stock_receipts" (product_variant_id);

-- Down Migration
DROP TABLE "stock_receipts";