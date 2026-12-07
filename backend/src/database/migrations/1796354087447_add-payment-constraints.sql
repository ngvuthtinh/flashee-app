-- Up Migration
ALTER TABLE "orders" DROP CONSTRAINT orders_payment_status_check;
ALTER TABLE "orders" ADD CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('UNPAID', 'PAID', 'REFUNDED'));
ALTER TABLE "orders" ADD CONSTRAINT orders_state_check CHECK (
    (status = 'PENDING' AND payment_status = 'UNPAID')
    OR (status = 'PAID' AND payment_status = 'PAID')
    OR status = 'CANCELLED');
ALTER TABLE "payments" ADD CONSTRAINT payments_status_check CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED'));
ALTER TABLE "payments" ADD CONSTRAINT payments_amount_check CHECK (amount > 0);
ALTER TABLE "payments" ADD CONSTRAINT payments_transaction_id_key UNIQUE (transaction_id);
CREATE UNIQUE INDEX payments_one_pending ON "payments" (order_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX payments_one_succeeded ON "payments" (order_id) WHERE status = 'SUCCEEDED';

-- Down Migration
DROP INDEX payments_one_succeeded;
DROP INDEX payments_one_pending;
ALTER TABLE "payments" DROP CONSTRAINT payments_transaction_id_key;
ALTER TABLE "payments" DROP CONSTRAINT payments_amount_check;
ALTER TABLE "payments" DROP CONSTRAINT payments_status_check;
ALTER TABLE "orders" DROP CONSTRAINT orders_state_check;
ALTER TABLE "orders" DROP CONSTRAINT orders_payment_status_check;
ALTER TABLE "orders" ADD CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('UNPAID', 'PAID'));