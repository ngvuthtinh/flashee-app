import { withTransaction } from '../database/transaction';
import { AppError } from '../errors/AppError';
import { productRepository } from '../repository/Product';
import { stockReceiptRepository } from '../repository/StockReceipt';
import { NewStockReceipt } from '../model/Product';

export const inventoryService = {
    async list(limit: number, after: string | null) {
        const rows = await productRepository.findVariantStockPage(limit + 1, after);
        const hasMore = rows.length > limit;
        const items = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? items[items.length - 1]!.id : null;
        return { items, pagination: { limit, has_more: hasMore, next_cursor: nextCursor } };
    },

    async receive(receipt: NewStockReceipt) {
        return withTransaction(async (client) => {
            const isNew = await stockReceiptRepository.create(receipt, client);

            if (isNew) {
                await productRepository.incrementStock(receipt.variantId, receipt.quantity, client);
            } else {
                const old = await stockReceiptRepository.findByReference(receipt.reference, client);
                if (!old) throw AppError.notFound('Product variant not found');
                if (old.product_variant_id !== receipt.variantId || old.quantity !== receipt.quantity) {
                    throw AppError.unprocessable('This reference was already used for a different receipt');
                }
            }

            const variant = await productRepository.findVariantStockById(receipt.variantId, client);
            return { variant: variant!, applied: isNew };
        });
    },
};