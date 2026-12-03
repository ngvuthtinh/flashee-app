-- Up Migration
ALTER TABLE "orders" ADD COLUMN "idempotency_key" varchar(255);
ALTER TABLE "orders" ADD COLUMN "request_hash" varchar(64);
ALTER TABLE "orders" ADD CONSTRAINT orders_user_key_unique UNIQUE (user_id, idempotency_key);
ALTER TABLE "orders" ADD CONSTRAINT orders_idempotency_pair_check
    CHECK ((idempotency_key IS NULL) = (request_hash IS NULL));

-- Down Migration
ALTER TABLE "orders" DROP CONSTRAINT orders_idempotency_pair_check;
ALTER TABLE "orders" DROP CONSTRAINT orders_user_key_unique;
ALTER TABLE "orders" DROP COLUMN "request_hash";
ALTER TABLE "orders" DROP COLUMN "idempotency_key";