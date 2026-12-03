-- Up Migration
ALTER TABLE "orders" ALTER COLUMN "order_code" SET NOT NULL;
ALTER TABLE "orders" ADD CONSTRAINT orders_status_check CHECK (status IN ('PENDING', 'PAID', 'CANCELLED'));
ALTER TABLE "orders" ADD CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('UNPAID', 'PAID'));
ALTER TABLE "orders" ADD CONSTRAINT orders_amounts_check
    CHECK (subtotal_amount >= 0 AND shipping_fee >= 0 AND discount_amount >= 0 AND total_amount >= 0
           AND total_amount = subtotal_amount + shipping_fee - discount_amount);
ALTER TABLE "order_items" ADD CONSTRAINT order_items_amounts_check
    CHECK (quantity > 0 AND unit_price >= 0 AND subtotal = unit_price * quantity);
ALTER TABLE "order_items" ADD CONSTRAINT order_items_order_variant_key UNIQUE (order_id, product_variant_id);

-- Down Migration
ALTER TABLE "order_items" DROP CONSTRAINT order_items_order_variant_key;
ALTER TABLE "order_items" DROP CONSTRAINT order_items_amounts_check;
ALTER TABLE "orders" DROP CONSTRAINT orders_amounts_check;
ALTER TABLE "orders" DROP CONSTRAINT orders_payment_status_check;
ALTER TABLE "orders" DROP CONSTRAINT orders_status_check;
ALTER TABLE "orders" ALTER COLUMN "order_code" DROP NOT NULL;