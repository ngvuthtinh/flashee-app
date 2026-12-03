import { v7 as uuidv7 } from 'uuid';
import pool from '../config/db';
import { Db } from '../database/transaction';

export const orderRepository = {
    async create(
        data: { userId: string; orderCode: string; address: string; idempotencyKey: string | null; requestHash: string | null },
        db: Db = pool,
    ): Promise<string> {
        const id = uuidv7();
        await db.query(
            `INSERT INTO orders (id, user_id, order_code, shipping_address, subtotal_amount, total_amount, idempotency_key, request_hash)
         VALUES ($1, $2, $3, $4, 0, 0, $5, $6);`,
            [id, data.userId, data.orderCode, data.address, data.idempotencyKey, data.requestHash],
        );
        return id;
    },

    async findByIdempotencyKey(userId: string, key: string, db: Db = pool) {
        const result = await db.query(
            `SELECT id, order_code, status, payment_status, total_amount, shipping_address, request_hash
         FROM orders WHERE user_id = $1 AND idempotency_key = $2;`,
            [userId, key],
        );
        return result.rows[0] || null;
    },

    async addItem(orderId: string, variantId: string, quantity: number, unitPrice: string, db: Db = pool) {
        await db.query(
            `INSERT INTO order_items (id, order_id, product_variant_id, quantity, unit_price, subtotal)
             VALUES ($1, $2, $3, $4::int, $5::numeric, $5::numeric * $4::int);`,
            [uuidv7(), orderId, variantId, quantity, unitPrice],
        );
    },

    async updateTotals(orderId: string, db: Db = pool) {
        const result = await db.query(
            `UPDATE orders o
             SET subtotal_amount = s.sum, total_amount = s.sum + o.shipping_fee - o.discount_amount
             FROM (SELECT SUM(subtotal) AS sum FROM order_items WHERE order_id = $1) s
             WHERE o.id = $1
             RETURNING o.id, o.order_code, o.status, o.payment_status, o.total_amount, o.shipping_address;`,
            [orderId],
        );
        return result.rows[0]!;
    },
};