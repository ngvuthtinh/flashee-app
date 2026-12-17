-- Up Migration
CREATE INDEX orders_paid_at_idx ON "orders" (paid_at) WHERE status = 'PAID';

-- Down Migration
DROP INDEX orders_paid_at_idx;