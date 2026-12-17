import { v7 as uuidv7 } from 'uuid';
import { Db } from '../database/transaction';
import { NewStockReceipt } from '../model/Product';

export const stockReceiptRepository = {
    // Ghi phiếu nhập kho. reference đã có thì không ghi (DO NOTHING) -> trả false, nghĩa là request bị lặp.
    async create(data: NewStockReceipt, db: Db): Promise<boolean> {
        const query = `INSERT INTO stock_receipts (id, product_variant_id, quantity, reference, created_by)
                       SELECT $1::uuid, v.id, $3::int, $4::varchar, $5::uuid
                       FROM product_variants v WHERE v.id = $2
                       ON CONFLICT (reference) DO NOTHING;`;
        const result = await db.query(query, [uuidv7(), data.variantId, data.quantity, data.reference, data.adminId]);
        return result.rowCount === 1;
    },

    // Lấy phiếu cũ theo reference để so với request lặp lại.
    async findByReference(reference: string, db: Db): Promise<{ product_variant_id: string; quantity: number } | null> {
        const query = `SELECT product_variant_id, quantity FROM stock_receipts WHERE reference = $1;`;
        const result = await db.query<{ product_variant_id: string; quantity: number }>(query, [reference]);
        return result.rows[0] || null;
    },
};