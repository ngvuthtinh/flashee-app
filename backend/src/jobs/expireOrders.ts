import pool from '../config/db';
import { orderExpiryService } from '../service/orderExpiry';

async function main(): Promise<void> {
    try {
        await orderExpiryService.run();
    } catch (err) {
        console.error('❌ Expiry failed:', err);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();