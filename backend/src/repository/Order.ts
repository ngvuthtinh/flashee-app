import { v7 as uuidv7 } from 'uuid';
import pool from '../config/db';
import { Db } from '../database/transaction';
import { NewOrder, NewOrderItem, OrderLine, OrderSummary, OrderItemDetail, AdminOrderSummary } from '../model/Order';

export const orderRepository = {
    // Tạo đơn rỗng (tổng tiền = 0) để giữ chỗ cho Idempotency-Key; các dòng hàng thêm sau.
    async create(data: NewOrder, db: Db = pool): Promise<string> {
        const id = uuidv7();
        const query = `INSERT INTO orders (id, user_id, order_code, shipping_address,
                                           subtotal_amount, total_amount, idempotency_key, request_hash)
                       VALUES ($1, $2, $3, $4, 0, 0, $5, $6);`;
        await db.query(query, [id, data.userId, data.orderCode, data.address, data.idempotencyKey, data.requestHash]);
        return id;
    },

    // Tìm đơn đã tạo bằng cùng Idempotency-Key (client retry thì trả lại đơn cũ).
    async findByIdempotencyKey(userId: string, key: string, db: Db = pool): Promise<(OrderSummary & { request_hash: string }) | null> {
        const query = `SELECT id, order_code, status, payment_status, fulfillment_status, total_amount, shipping_address, created_at, request_hash
                       FROM orders
                       WHERE user_id = $1 AND idempotency_key = $2;`;
        const result = await db.query<OrderSummary & { request_hash: string }>(query, [userId, key]);
        return result.rows[0] || null;
    },

    // Thêm một dòng hàng vào đơn, chốt giá (unit_price) tại thời điểm mua.
    async addItem(data: NewOrderItem, db: Db = pool): Promise<void> {
        const query = `INSERT INTO order_items (id, order_id, product_variant_id, quantity, unit_price, subtotal)
                       VALUES ($1, $2, $3, $4::int, $5::numeric, $5::numeric * $4::int);`;
        await db.query(query, [uuidv7(), data.orderId, data.variantId, data.quantity, data.unitPrice]);
    },

    // Tính lại tổng tiền từ order_items rồi ghi vào đơn (không nhận số tiền từ bên ngoài).
    async updateTotals(orderId: string, db: Db = pool): Promise<OrderSummary> {
        const query = `UPDATE orders o
                       SET subtotal_amount = s.sum, total_amount = s.sum + o.shipping_fee - o.discount_amount
                       FROM (SELECT SUM(subtotal) AS sum FROM order_items WHERE order_id = $1) s
                       WHERE o.id = $1
                       RETURNING o.id, o.order_code, o.status, o.payment_status, o.fulfillment_status,
                                 o.total_amount, o.shipping_address, o.created_at;`;
        const result = await db.query<OrderSummary>(query, [orderId]);
        return result.rows[0]!;
    },

    // Tìm đơn theo id, chỉ trả về nếu đúng là của userId (khách chỉ xem được đơn của mình).
    async findByIdForUser(orderId: string, userId: string, db: Db = pool): Promise<OrderSummary | null> {
        const query = `SELECT id, order_code, status, payment_status, fulfillment_status, total_amount, shipping_address, created_at
                       FROM orders
                       WHERE id = $1 AND user_id = $2;`;
        const result = await db.query<OrderSummary>(query, [orderId, userId]);
        return result.rows[0] || null;
    },

    // PENDING/UNPAID -> PAID, ghi luôn giờ trả tiền. Trả false nếu đơn không còn ở trạng thái đó.
    async markPaid(id: string, db: Db): Promise<boolean> {
        const query = `UPDATE orders SET status = 'PAID', payment_status = 'PAID', paid_at = now()
                       WHERE id = $1 AND status = 'PENDING' AND payment_status = 'UNPAID';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // Tiền về sau khi đơn đã huỷ: giữ CANCELLED, chỉ ghi payment_status = PAID (shop đang nợ khách, chờ refund).
    async markPaidAfterCancel(id: string, db: Db): Promise<void> {
        const query = `UPDATE orders SET payment_status = 'PAID'
                       WHERE id = $1 AND status = 'CANCELLED' AND payment_status = 'UNPAID';`;
        await db.query(query, [id]);
    },

    // Đơn chưa trả tiền quá `minutes` phút, cho job tự huỷ đơn hết hạn.
    async findExpiredIds(minutes: number, limit: number, db: Db = pool): Promise<string[]> {
        const query = `SELECT id FROM orders
                       WHERE status = 'PENDING' AND payment_status = 'UNPAID'
                         AND created_at < now() - make_interval(mins => $1)
                       ORDER BY created_at
                       LIMIT $2;`;
        const result = await db.query<{ id: string }>(query, [minutes, limit]);
        return result.rows.map((row) => row.id);
    },

    // PENDING/UNPAID -> CANCELLED. Trả false nếu đơn đã được trả tiền hoặc đã huỷ.
    async cancelIfUnpaid(id: string, db: Db): Promise<boolean> {
        const query = `UPDATE orders SET status = 'CANCELLED'
                       WHERE id = $1 AND status = 'PENDING' AND payment_status = 'UNPAID';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // Chỉ lấy variant và quantity của đơn, theo thứ tự variant_id (quy ước khoá, tránh deadlock). Dùng để restock.
    async findItems(orderId: string, db: Db): Promise<OrderLine[]> {
        const query = `SELECT product_variant_id, quantity
                       FROM order_items
                       WHERE order_id = $1
                       ORDER BY product_variant_id;`;
        const result = await db.query<OrderLine>(query, [orderId]);
        return result.rows;
    },

    // Một trang đơn của riêng userId, mới nhất trước (cursor pagination).
    async findPageForUser(userId: string, limit: number, after: string | null, db: Db = pool): Promise<OrderSummary[]> {
        const query = `SELECT id, order_code, status, payment_status, fulfillment_status, total_amount, shipping_address, created_at
                   FROM orders
                   WHERE user_id = $1 AND ($3::uuid IS NULL OR id < $3)
                   ORDER BY id DESC
                   LIMIT $2;`;
        const result = await db.query<OrderSummary>(query, [userId, limit, after]);
        return result.rows;
    },

    // Lấy tên sản phẩm, ảnh, giá của từng dòng trong đơn. Dùng để hiển thị trang chi tiết đơn.
    async findItemsDetail(orderId: string, db: Db = pool): Promise<OrderItemDetail[]> {
        const query = `SELECT p.name AS product_name, v.color, v.size, oi.quantity, oi.unit_price, oi.subtotal,
                          (SELECT i.image_url FROM product_images i
                            WHERE i.product_id = p.id
                            ORDER BY (i.color IS NOT DISTINCT FROM v.color) DESC, i.is_thumbnail DESC, i.id
                            LIMIT 1) AS image_url
                   FROM order_items oi
                   JOIN product_variants v ON v.id = oi.product_variant_id
                   JOIN products p ON p.id = v.product_id
                   WHERE oi.order_id = $1
                   ORDER BY oi.id;`;
        const result = await db.query<OrderItemDetail>(query, [orderId]);
        return result.rows;
    },

    // Tìm đơn theo id, KHÔNG kiểm tra chủ đơn. Chỉ dùng cho admin hoặc code nội bộ.
    async findById(orderId: string, db: Db = pool): Promise<OrderSummary | null> {
        const query = `SELECT id, order_code, status, payment_status, fulfillment_status, total_amount, shipping_address, created_at
                   FROM orders
                   WHERE id = $1;`;
        const result = await db.query<OrderSummary>(query, [orderId]);
        return result.rows[0] || null;
    },

    // PAID -> CANCELLED, chỉ khi chưa gửi hàng (UNFULFILLED). Dùng cho refund.
    async cancelIfPaid(id: string, db: Db): Promise<boolean> {
        const query = `UPDATE orders SET status = 'CANCELLED'
                   WHERE id = $1 AND status = 'PAID' AND payment_status = 'PAID'
                     AND fulfillment_status = 'UNFULFILLED';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // Đơn đã huỷ và đã trả tiền -> payment_status = REFUNDED (sau khi cổng đã hoàn tiền).
    async markRefunded(id: string, db: Db): Promise<void> {
        const query = `UPDATE orders SET payment_status = 'REFUNDED'
                   WHERE id = $1 AND status = 'CANCELLED' AND payment_status = 'PAID';`;
        await db.query(query, [id]);
    },

    // PAID/UNFULFILLED -> SHIPPED (đã giao cho đơn vị vận chuyển). Trả false nếu sai trạng thái.
    async markShipped(id: string, db: Db = pool): Promise<boolean> {
        const query = `UPDATE orders SET fulfillment_status = 'SHIPPED'
                   WHERE id = $1 AND status = 'PAID' AND fulfillment_status = 'UNFULFILLED';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // SHIPPED -> DELIVERED (khách đã nhận hàng). Trả false nếu sai trạng thái.
    async markDelivered(id: string, db: Db = pool): Promise<boolean> {
        const query = `UPDATE orders SET fulfillment_status = 'DELIVERED'
                   WHERE id = $1 AND fulfillment_status = 'SHIPPED';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // Admin: một trang đơn của TẤT CẢ khách, kèm email khách. status/fulfillmentStatus = null thì không lọc.
    async findPage(
        filter: { status: string | null; fulfillmentStatus: string | null },
        limit: number, after: string | null, db: Db = pool,
    ): Promise<AdminOrderSummary[]> {
        const query = `SELECT o.id, o.user_id, o.order_code, o.status, o.payment_status, o.fulfillment_status,
                          o.total_amount, o.shipping_address, o.created_at, u.email_address AS customer_email, u.banned_at AS customer_banned_at
                   FROM orders o
                   JOIN users u ON u.id = o.user_id
                   WHERE ($2::uuid IS NULL OR o.id < $2)
                     AND ($3::text IS NULL OR o.status = $3)
                     AND ($4::text IS NULL OR o.fulfillment_status = $4)
                   ORDER BY o.id DESC
                   LIMIT $1;`;
        const result = await db.query<AdminOrderSummary>(query, [limit, after, filter.status, filter.fulfillmentStatus]);
        return result.rows;
    },

    // Admin: một đơn theo id, kèm chủ đơn (user_id, email) để hiện nút ban.
    async findWithCustomerById(orderId: string, db: Db = pool): Promise<AdminOrderSummary | null> {
        const query = `SELECT o.id, o.user_id, o.order_code, o.status, o.payment_status, o.fulfillment_status,
                          o.total_amount, o.shipping_address, o.created_at, u.email_address AS customer_email, u.banned_at AS customer_banned_at
                   FROM orders o
                   JOIN users u ON u.id = o.user_id
                   WHERE o.id = $1;`;
        const result = await db.query<AdminOrderSummary>(query, [orderId]);
        return result.rows[0] || null;
    },
};
