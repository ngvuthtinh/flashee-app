import { v7 as uuidv7 } from 'uuid';
import pool from '../config/db';
import { Db } from '../database/transaction';
import { GatewayEvent, Payment } from '../model/Order';

export const paymentRepository = {
    // Mỗi đơn chỉ có một payment PENDING: chưa có thì tạo, có rồi thì trả cái cũ.
    async findOrCreatePending(orderId: string, amount: string, db: Db = pool): Promise<Payment> {
        const insert = `INSERT INTO payments (id, order_id, payment_method, amount)
                    VALUES ($1, $2, 'MOCK', $3)
                    ON CONFLICT (order_id) WHERE status = 'PENDING' DO NOTHING;`;
        await db.query(insert, [uuidv7(), orderId, amount]);

        const query = `SELECT id, order_id, amount, status
                   FROM payments
                   WHERE order_id = $1 AND status = 'PENDING';`;
        const result = await db.query<Payment>(query, [orderId]);
        return result.rows[0]!;
    },

    // Đọc payment và khoá row (FOR UPDATE) để webhook gửi trùng xử lý lần lượt, không đua nhau.
    async findByIdForUpdate(id: string, db: Db): Promise<Payment | null> {
        const query = `SELECT id, order_id, status FROM payments WHERE id = $1 FOR UPDATE;`;
        const result = await db.query<Payment>(query, [id]);
        return result.rows[0] || null;
    },

    // Ghi log giao dịch từ cổng (append-only). Trùng transaction_code thì bỏ qua -> false (webhook lặp).
    async addTransaction(event: GatewayEvent, db: Db): Promise<boolean> {
        const query = `INSERT INTO payment_transactions
                       (id, payment_id, gateway_name, transaction_code, amount, status, raw_response)
                   VALUES ($1, $2, 'MOCK', $3, $4, $5, $6)
                   ON CONFLICT (gateway_name, transaction_code) DO NOTHING;`;
        const result = await db.query(query,
            [uuidv7(), event.paymentId, event.code, event.amount, event.status, event.raw]);
        return result.rowCount === 1;
    },

    // PENDING -> SUCCEEDED/FAILED, chỉ khi số tiền khớp. Trả false nếu đã xử lý rồi hoặc sai số tiền.
    async finish(event: GatewayEvent, db: Db): Promise<boolean> {
        const query = `UPDATE payments SET status = $2, transaction_id = $3
                   WHERE id = $1 AND status = 'PENDING' AND amount = $4::numeric;`;
        const result = await db.query(query, [event.paymentId, event.status, event.code, event.amount]);
        return result.rowCount === 1;
    },

    // Payment đã thanh toán thành công của đơn (dùng cho refund).
    async findSucceeded(orderId: string, db: Db = pool): Promise<Payment | null> {
        const query = `SELECT id, order_id, amount, status
                   FROM payments
                   WHERE order_id = $1 AND status = 'SUCCEEDED';`;
        const result = await db.query<Payment>(query, [orderId]);
        return result.rows[0] || null;
    },

    // SUCCEEDED -> REFUNDED.
    async markRefunded(id: string, db: Db): Promise<boolean> {
        const query = `UPDATE payments SET status = 'REFUNDED' WHERE id = $1 AND status = 'SUCCEEDED';`;
        const result = await db.query(query, [id]);
        return result.rowCount === 1;
    },

};