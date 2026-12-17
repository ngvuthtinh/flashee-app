-- Up Migration
ALTER TABLE "orders" ADD COLUMN fulfillment_status varchar(20) NOT NULL DEFAULT 'UNFULFILLED';
ALTER TABLE "orders" ADD CONSTRAINT orders_fulfillment_status_check
    CHECK (fulfillment_status IN ('UNFULFILLED', 'SHIPPED', 'DELIVERED'));
ALTER TABLE "orders" ADD CONSTRAINT orders_fulfillment_state_check
    CHECK (fulfillment_status = 'UNFULFILLED' OR status = 'PAID');

-- Down Migration
ALTER TABLE "orders" DROP CONSTRAINT orders_fulfillment_state_check;
ALTER TABLE "orders" DROP CONSTRAINT orders_fulfillment_status_check;
ALTER TABLE "orders" DROP COLUMN fulfillment_status;