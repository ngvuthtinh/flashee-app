-- Up Migration
ALTER TABLE "cart_items" ADD CONSTRAINT cart_items_quantity_check CHECK (quantity > 0);

-- Down Migration
ALTER TABLE "cart_items" DROP CONSTRAINT cart_items_quantity_check;
