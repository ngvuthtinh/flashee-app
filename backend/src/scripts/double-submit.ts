// The same checkout sent many times (double click, retry after a lost response) must create one order.
// Needs the API running (npm run dev). Run with: npm run test:double
import { randomUUID } from 'node:crypto';
import pool from '../config/db';

const API = 'http://localhost:3000/api';
const COPIES = 10;
const STOCK = 100;
const SKU = 'UBL-BLK-42';
const EMAIL_PREFIX = 'double-';

let failed = 0;
function check(label: string, ok: boolean, detail: unknown = '') {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail === '' ? '' : `  (${JSON.stringify(detail)})`}`);
}

async function post(path: string, body: unknown, token?: string, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', ...extra };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as any };
}

async function prepareBuyer(name: string, variantId: string, quantity = 1) {
    const registered = await post('/auth/register', {
        user_name: `double ${name}`,
        email_address: `${EMAIL_PREFIX}${name}-${Date.now()}@example.com`,
        phone_number: '0900000000',
        password: 'Double-test-123',
    });
    if (registered.status !== 201) throw new Error(`register failed: ${registered.status}`);
    const token: string = registered.body.data.accessToken;

    const added = await post('/cart/items', { product_variant_id: variantId, quantity }, token);
    if (added.status !== 201) throw new Error(`add to cart failed: ${added.status}`);
    return { token, itemId: added.body.data.item.id as string };
}

type Buyer = Awaited<ReturnType<typeof prepareBuyer>>;

function order(buyer: Buyer, key: string | null, address = '12 Le Loi') {
    return post('/orders', { shipping_address: address, cart_item_ids: [buyer.itemId] }, buyer.token,
        key ? { 'Idempotency-Key': key } : {});
}

const USERS = `SELECT id FROM users WHERE email_address LIKE '${EMAIL_PREFIX}%@example.com'`;

async function orderCount(): Promise<number> {
    const result = await pool.query<{ count: string }>(`SELECT count(*) FROM orders WHERE user_id IN (${USERS})`);
    return Number(result.rows[0]!.count);
}

async function cleanup() {
    await pool.query(`DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE user_id IN (${USERS}))`);
    await pool.query(`DELETE FROM orders WHERE user_id IN (${USERS})`);
    await pool.query(`DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id IN (${USERS}))`);
    await pool.query(`DELETE FROM carts WHERE user_id IN (${USERS})`);
    await pool.query(`DELETE FROM users WHERE id IN (${USERS})`);
}

async function main() {
    const found = await pool.query<{ id: string; stock_quantity: number }>(
        'SELECT id, stock_quantity FROM product_variants WHERE sku = $1', [SKU]);
    const variant = found.rows[0];
    if (!variant) throw new Error(`${SKU} not found, run npm run db:seed`);

    const setStock = (stock: number) =>
        pool.query('UPDATE product_variants SET stock_quantity = $2 WHERE id = $1', [variant.id, stock]);
    const stockNow = async () => (await pool.query<{ stock_quantity: number }>(
        'SELECT stock_quantity FROM product_variants WHERE id = $1', [variant.id])).rows[0]!.stock_quantity;
    const statuses = (results: { status: number }[]) => results.reduce<Record<number, number>>(
        (acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});

    try {
        await setStock(STOCK);

        console.log('--- same Idempotency-Key, sent concurrently');
        const a = await prepareBuyer('a', variant.id);
        const key = randomUUID();
        const same = await Promise.all(Array.from({ length: COPIES }, () => order(a, key)));
        const ids = new Set(same.map((r) => r.body.data?.order?.id));
        check(`all ${COPIES} get 201`, same.every((r) => r.status === 201), statuses(same));
        check('all see the same order', ids.size === 1 && !ids.has(undefined), ids.size);
        check('1 order in the database', (await orderCount()) === 1, await orderCount());
        check('stock taken once', (await stockNow()) === STOCK - 1, await stockNow());

        console.log('--- retries after it finished');
        const again = await order(a, key);
        check('same key again returns that order', again.status === 201 && ids.has(again.body.data.order.id), again.status);
        const changed = await order(a, key, 'another address');
        check('same key, different request -> 422', changed.status === 422, changed.status);

        console.log('--- no key, sent concurrently');
        const b = await prepareBuyer('b', variant.id);
        const noKey = await Promise.all(Array.from({ length: COPIES }, () => order(b, null)));
        check('exactly one succeeds', noKey.filter((r) => r.status === 201).length === 1, statuses(noKey));
        check('2 orders in total', (await orderCount()) === 2, await orderCount());
        check('stock taken once more', (await stockNow()) === STOCK - 2, await stockNow());

        console.log('--- keys are per user, and a failed attempt releases its key');
        const c = await prepareBuyer('c', variant.id, 2);
        await setStock(1);
        const soldOut = await order(c, key);
        check("another user's same key is independent (409, not their order)", soldOut.status === 409, soldOut.status);
        await setStock(STOCK);
        const retried = await order(c, key);
        check('retry with that key after restock -> 201', retried.status === 201 && !ids.has(retried.body.data.order.id), retried.status);
    } finally {
        await cleanup();
        await setStock(variant.stock_quantity);
    }

    console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
    if (failed) process.exitCode = 1;
}

main()
    .catch((err) => { console.error(err.message ?? err); process.exitCode = 1; })
    .finally(() => pool.end());
