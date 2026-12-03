// Concurrent two-item checkouts where half of the buyers added the items in the opposite order.
// If checkout locks rows in cart order, two transactions can wait on each other (deadlock, 40P01).
// Needs the API running (npm run dev). Run with: npm run test:deadlock
import assert from 'node:assert/strict';
import pool from '../config/db';

const API = 'http://localhost:3000/api';
const BUYERS = 20;
const STOCK = 100; // plenty, so every order should succeed
const SKUS = ['UBL-BLK-42', 'UBL-BLK-43'];
const EMAIL_PREFIX = 'deadlock-';

async function post(path: string, body: unknown, token?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as any };
}

// The items are added one after the other, so the cart keeps the given order.
async function prepareBuyer(i: number, variantIds: string[]) {
    const registered = await post('/auth/register', {
        user_name: `buyer ${i}`,
        email_address: `${EMAIL_PREFIX}${Date.now()}-${i}@example.com`,
        phone_number: '0900000000',
        password: 'Deadlock-test-123',
    });
    assert.equal(registered.status, 201, 'register failed');
    const token: string = registered.body.data.accessToken;

    const itemIds: string[] = [];
    for (const variantId of variantIds) {
        const added = await post('/cart/items', { product_variant_id: variantId, quantity: 1 }, token);
        assert.equal(added.status, 201, 'add to cart failed');
        itemIds.push(added.body.data.item.id);
    }
    return { token, itemIds };
}

// Children before parents because of the foreign keys; sessions cascade with their user.
async function cleanup() {
    const users = `SELECT id FROM users WHERE email_address LIKE '${EMAIL_PREFIX}%@example.com'`;
    await pool.query(`DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE user_id IN (${users}))`);
    await pool.query(`DELETE FROM orders WHERE user_id IN (${users})`);
    await pool.query(`DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id IN (${users}))`);
    await pool.query(`DELETE FROM carts WHERE user_id IN (${users})`);
    await pool.query(`DELETE FROM users WHERE id IN (${users})`);
}

// Postgres counts every deadlock it had to break; the counter is flushed with a short delay.
async function deadlockCount(): Promise<number> {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const result = await pool.query<{ deadlocks: string }>(
        'SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()');
    return Number(result.rows[0]!.deadlocks);
}

async function main() {
    const found = await pool.query<{ id: string; stock_quantity: number }>(
        'SELECT id, stock_quantity FROM product_variants WHERE sku = ANY($1) ORDER BY sku', [SKUS]);
    if (found.rows.length !== SKUS.length) throw new Error('variants not found, run npm run db:seed');
    const [first, second] = found.rows as [typeof found.rows[number], typeof found.rows[number]];

    const setStock = (id: string, stock: number) =>
        pool.query('UPDATE product_variants SET stock_quantity = $2 WHERE id = $1', [id, stock]);

    try {
        for (const variant of found.rows) await setStock(variant.id, STOCK);

        const buyers = [];
        for (let i = 0; i < BUYERS; i++) {
            const order = i % 2 === 0 ? [first.id, second.id] : [second.id, first.id];
            buyers.push(await prepareBuyer(i, order));
        }

        const deadlocksBefore = await deadlockCount();
        const startedAt = performance.now();
        const results = await Promise.all(buyers.map((b) =>
            post('/orders', { shipping_address: 'test', cart_item_ids: b.itemIds }, b.token)));
        const elapsed = Math.round(performance.now() - startedAt);
        const deadlocks = (await deadlockCount()) - deadlocksBefore;

        const byStatus: Record<number, number> = {};
        for (const r of results) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;

        console.log({ byStatus, deadlocks, elapsedMs: elapsed });

        assert.equal(deadlocks, 0, `DEADLOCK: Postgres aborted ${deadlocks} transaction(s)`);
        assert.equal(byStatus[201] ?? 0, BUYERS, 'every order should succeed');
        console.log('PASS');
    } finally {
        await cleanup();
        for (const variant of found.rows) await setStock(variant.id, variant.stock_quantity);
    }
}

main()
    .catch((err) => { console.error(err.message ?? err); process.exitCode = 1; })
    .finally(() => pool.end());
