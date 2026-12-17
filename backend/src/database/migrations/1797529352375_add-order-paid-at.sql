-- Up Migration
ALTER TABLE "orders" ADD COLUMN paid_at timestamptz;

-- Đơn đã từng trả tiền: lấy giờ giao dịch thành công đầu tiên của cổng
UPDATE orders o
SET paid_at = t.paid_at
FROM (
    SELECT p.order_id, min(pt.created_at) AS paid_at
    FROM payments p
    JOIN payment_transactions pt ON pt.payment_id = p.id AND pt.status = 'SUCCEEDED'
    GROUP BY p.order_id
) t
WHERE o.id = t.order_id;

-- Đơn PAID mà không có log giao dịch (dữ liệu cũ): tạm lấy updated_at
UPDATE orders SET paid_at = updated_at WHERE status = 'PAID' AND paid_at IS NULL;

ALTER TABLE "orders" ADD CONSTRAINT orders_paid_at_check CHECK (status <> 'PAID' OR paid_at IS NOT NULL);

-- Down Migration
ALTER TABLE "orders" DROP CONSTRAINT orders_paid_at_check;
ALTER TABLE "orders" DROP COLUMN paid_at;