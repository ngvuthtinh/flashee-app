import pool from '../config/db';
import { withTransaction } from '../database/transaction';
import { orderRepository } from '../repository/Order';
import { productRepository } from '../repository/Product';

const TIMEOUT_MINUTES = Number(process.env['ORDER_PAYMENT_TIMEOUT_MINUTES'] ?? 15);
const EXPIRY_LOCK_ID = 727002;   // khác khoá của cleanup (727001)
const BATCH_SIZE = 100;

async function expireOne(orderId: string): Promise<boolean> {
    return withTransaction(async (client) => {
        // Huỷ TRƯỚC: không huỷ được nghĩa là đơn vừa được trả, đừng đụng vào kho
        if (!(await orderRepository.cancelIfUnpaid(orderId, client))) return false;

        for (const item of await orderRepository.findItems(orderId, client)) {
            await productRepository.incrementStock(item.product_variant_id, item.quantity, client);
        }
        return true;
    });
}

async function expireAll(): Promise<number> {
    let cancelled = 0;
    for (const orderId of await orderRepository.findExpiredIds(TIMEOUT_MINUTES, BATCH_SIZE)) {
        if (await expireOne(orderId)) cancelled++;
    }
    console.log(`⏰ Expiry: cancelled ${cancelled} unpaid orders`);
    return cancelled;
}

async function runExclusive(): Promise<number | null> {
    const client = await pool.connect();
    try {
        const { rows } = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [EXPIRY_LOCK_ID]);
        if (!rows[0]!.locked) {
            console.log('⏭️ Expiry skipped: another run holds the lock');
            return null;
        }
        try {
            return await expireAll();
        } finally {
            await client.query('SELECT pg_advisory_unlock($1)', [EXPIRY_LOCK_ID]);
        }
    } finally {
        client.release();
    }
}

export const orderExpiryService = { run: runExclusive };