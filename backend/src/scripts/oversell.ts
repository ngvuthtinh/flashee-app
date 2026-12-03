// Fires many concurrent checkouts at one scarce variant and checks that nothing is oversold.
// Needs the API running (npm run dev). Run with: npm run test:oversell
import assert from 'node:assert/strict';
import pool from '../config/db';

const API = 'http://localhost:3000/api';
const BUYERS = 20;
const STOCK = 5;
const SKU = 'UBL-BLK-42';
const EMAIL_PREFIX = 'oversell-';

async function post(path: string, body: unknown, token?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as any };
}

async function prepareBuyer(i: number, variantId: string) {
    const registered = await post('/auth/register', {
        user_name: `buyer ${i}`,
        email_address: `${EMAIL_PREFIX}${Date.now()}-${i}@example.com`,
        phone_number: '0900000000',
        password: 'Oversell-test-123',
    });
    assert.equal(registered.status, 201, 'register failed');
    const token: string = registered.body.data.accessToken;

    const added = await post('/cart/items', { product_variant_id: variantId, quantity: 1 }, token);
    assert.equal(added.status, 201, 'add to cart failed');
    return { token, itemId: added.body.data.item.id as string };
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

async function main() {
    const found = await pool.query<{ id: string; stock_quantity: number }>(
        'SELECT id, stock_quantity FROM product_variants WHERE sku = $1', [SKU]);
    const variant = found.rows[0];
    if (!variant) throw new Error(`${SKU} not found, run npm run db:seed`);

    const setStock = (stock: number) =>
        pool.query('UPDATE product_variants SET stock_quantity = $2 WHERE id = $1', [variant.id, stock]);

    try {
        await setStock(STOCK);

        const buyers = [];
        for (let i = 0; i < BUYERS; i++) buyers.push(await prepareBuyer(i, variant.id));

        // All requests are started before any of them is awaited: this is what creates the race.
        const startedAt = performance.now();
        const results = await Promise.all(buyers.map((b) =>
            post('/orders', { shipping_address: 'test', cart_item_ids: [b.itemId] }, b.token)));
        const elapsed = Math.round(performance.now() - startedAt);

        const byStatus: Record<number, number> = {};
        for (const r of results) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;

        const left = (await pool.query<{ stock_quantity: number }>(
            'SELECT stock_quantity FROM product_variants WHERE id = $1', [variant.id])).rows[0]!.stock_quantity;
        const succeeded = byStatus[201] ?? 0;

        console.log({ byStatus, succeeded, stockLeft: left, elapsedMs: elapsed });

        assert.equal(succeeded, Math.min(BUYERS, STOCK), `OVERSELL: ${succeeded} orders for ${STOCK} items`);
        assert.equal(left, STOCK - succeeded, `LOST UPDATE: stock is ${left}, expected ${STOCK - succeeded}`);
        console.log('PASS');
    } finally {
        await cleanup();
        await setStock(variant.stock_quantity);
    }
}

main()
    .catch((err) => { console.error(err.message ?? err); process.exitCode = 1; })
    .finally(() => pool.end());
