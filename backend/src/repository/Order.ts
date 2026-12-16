import { v7 as uuidv7 } from 'uuid';
import pool from '../config/db';
import { Db } from '../database/transaction';
import { NewOrder, NewOrderItem, OrderLine, OrderSummary, OrderItemDetail } from '../model/Order';

export const orderRepository = {
    async create(data: NewOrder, db: Db = pool): Promise<string> {
        const id = uuidv7();
        const query = `INSERT INTO orders (id, user_id, order_code, shipping_address,
                                           subtotal_amount, total_amount, idempotency_key, request_hash)
                       VALUES ($1, $2, $3, $4, 0, 0, $5, $6);`;
        await db.query(query, [id, data.userId, data.orderCode, data.address, data.idempotencyKey, data.requestHash]);
        return id;
    },

    async findByIdempotencyKey(userId: string, key: string, db: Db = pool): Promise<(OrderSummary & { request_hash: string }) | null> {
        const query = `SELECT id, order_code, status, payment_status, total_amount, shipping_address, created_at, request_hash
                       FROM orders
                       WHERE user_id = $1 AND idempotency_key = $2;`;
        const result = await db.query<OrderSummary & { request_hash: string }>(query, [userId, key]);
        return result.rows[0] || null;
    },

    async addItem(data: NewOrderItem, db: Db = pool): Promise<void> {
        const query = `INSERT INTO order_items (id, order_id, product_variant_id, quantity, unit_price, subtotal)
                       VALUES ($1, $2, $3, $4::int, $5::numeric, $5::numeric * $4::int);`;
        await db.query(query, [uuidv7(), data.orderId, data.variantId, data.quantity, data.unitPrice]);
    },

    async updateTotals(orderId: string, db: Db = pool): Promise<OrderSummary> {
        const query = `UPDATE orders o
                       SET subtotal_amount = s.sum, total_amount = s.sum + o.shipping_fee - o.discount_amount
                       FROM (SELECT SUM(subtotal) AS sum FROM order_items WHERE order_id = $1) s
                       WHERE o.id = $1
                       RETURNING o.id, o.order_code, o.status, o.payment_status,
                                 o.total_amount, o.shipping_address, o.created_at;`;
        const result = await db.query<OrderSummary>(query, [orderId]);
        return result.rows[0]!;
    },

    async findByIdForUser(orderId: string, userId: string, db: Db = pool): Promise<OrderSummary | null> {
        const query = `SELECT id, order_code, status, payment_status, total_amount, shipping_address, created_at
                       FROM orders
                       WHERE id = $1 AND user_id = $2;`;
        const result = await db.query<OrderSummary>(query, [orderId, userId]);
        return result.rows[0] || null;
    },

    async markPaid(id: string, db: Db): Promise<boolean> {
        const query = `UPDATE orders SET status = 'PAID', payment_status = 'PAID'
                       WHERE id = $1 AND status = 'PENDING' AND payment_status = 'UNPAID';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // Tiền đến sau khi đơn đã huỷ: ghi nhận là đang nợ khách
    async markPaidAfterCancel(id: string, db: Db): Promise<void> {
        const query = `UPDATE orders SET payment_status = 'PAID'
                       WHERE id = $1 AND status = 'CANCELLED' AND payment_status = 'UNPAID';`;
        await db.query(query, [id]);
    },

    async findExpiredIds(minutes: number, limit: number, db: Db = pool): Promise<string[]> {
        const query = `SELECT id FROM orders
                       WHERE status = 'PENDING' AND payment_status = 'UNPAID'
                         AND created_at < now() - make_interval(mins => $1)
                       ORDER BY created_at
                       LIMIT $2;`;
        const result = await db.query<{ id: string }>(query, [minutes, limit]);
        return result.rows.map((row) => row.id);
    },

    async cancelIfUnpaid(id: string, db: Db): Promise<boolean> {
        const query = `UPDATE orders SET status = 'CANCELLED'
                       WHERE id = $1 AND status = 'PENDING' AND payment_status = 'UNPAID';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    // Theo thứ tự variant_id, đúng quy ước khoá để không deadlock với checkout
    async findItems(orderId: string, db: Db): Promise<OrderLine[]> {
        const query = `SELECT product_variant_id, quantity
                       FROM order_items
                       WHERE order_id = $1
                       ORDER BY product_variant_id;`;
        const result = await db.query<OrderLine>(query, [orderId]);
        return result.rows;
    },

    async findPageForUser(userId: string, limit: number, after: string | null, db: Db = pool): Promise<OrderSummary[]> {
        const query = `SELECT id, order_code, status, payment_status, total_amount, shipping_address, created_at
                   FROM orders
                   WHERE user_id = $1 AND ($3::uuid IS NULL OR id < $3)
                   ORDER BY id DESC
                   LIMIT $2;`;
        const result = await db.query<OrderSummary>(query, [userId, limit, after]);
        return result.rows;
    },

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

    // Cho admin: không lọc theo chủ đơn
    async findById(orderId: string, db: Db = pool): Promise<OrderSummary | null> {
        const query = `SELECT id, order_code, status, payment_status, total_amount, shipping_address, created_at
                   FROM orders
                   WHERE id = $1;`;
        const result = await db.query<OrderSummary>(query, [orderId]);
        return result.rows[0] || null;
    },

    async cancelIfPaid(id: string, db: Db): Promise<boolean> {
        const query = `UPDATE orders SET status = 'CANCELLED'
                   WHERE id = $1 AND status = 'PAID' AND payment_status = 'PAID';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

    async markRefunded(id: string, db: Db): Promise<void> {
        const query = `UPDATE orders SET payment_status = 'REFUNDED'
                   WHERE id = $1 AND status = 'CANCELLED' AND payment_status = 'PAID';`;
        await db.query(query, [id]);
    },
};
