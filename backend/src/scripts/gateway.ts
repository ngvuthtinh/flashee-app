// Plays the role of the payment gateway: sends a signed webhook to the running API.
// Usage:  npm run gateway                                     list payments waiting to be paid
//         npm run gateway -- <paymentId>                      pay it
//         npm run gateway -- <paymentId> FAILED               make it fail
//         npm run gateway -- <paymentId> SUCCEEDED <amount> <transactionCode>   wrong amount, repeats...
import pool from '../config/db'; // first: it loads .env
import { randomUUID } from 'node:crypto';
import { sign } from '../config/paymentGateway';

const API = 'http://localhost:3000/api/webhooks/payment';

async function listPending(): Promise<void> {
    const { rows } = await pool.query(
        `SELECT p.id, p.amount, o.order_code FROM payments p JOIN orders o ON o.id = p.order_id
         WHERE p.status = 'PENDING' ORDER BY p.id DESC LIMIT 10;`);
    if (rows.length === 0) console.log('No pending payment. Place an order and press "Pay now" first.');
    for (const row of rows) console.log(`${row.id}  ${row.amount}  ${row.order_code}`);
}

async function main(): Promise<void> {
    const [paymentId, status = 'SUCCEEDED', amountArg, code = `TX-${randomUUID()}`] = process.argv.slice(2);
    if (!paymentId) return listPending();

    // Without an explicit amount, charge exactly what was asked for.
    let amount = amountArg;
    if (!amount) {
        const { rows } = await pool.query<{ amount: string }>('SELECT amount FROM payments WHERE id = $1;', [paymentId]);
        if (!rows[0]) throw new Error(`Payment ${paymentId} not found`);
        amount = rows[0].amount;
    }

    const body = JSON.stringify({ payment_id: paymentId, transaction_code: code, amount, status });
    const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Signature': sign(body) },
        body,
    });
    console.log(`${status} ${amount} (${code}) -> ${res.status} ${await res.text()}`);
}

main()
    .catch((err) => { console.error(err.message ?? err); process.exitCode = 1; })
    .finally(() => pool.end());
