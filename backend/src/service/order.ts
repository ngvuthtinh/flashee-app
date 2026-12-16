import { withTransaction } from "../database/transaction";
import { cartRepository } from "../repository/Cart";
import { AppError } from "../errors/AppError";
import { productRepository } from "../repository/Product";
import { orderRepository } from "../repository/Order";
import { createHash, randomBytes } from 'node:crypto';
import { isUniqueViolation } from "../database/errors";
import { restock } from "./restock";

function hashRequest(itemIds: string[], address: string): string {
    return createHash('sha256').update(JSON.stringify({ items: [...itemIds].sort(), address })).digest('hex');
}

export const orderService = {
    async checkout(userId: string, itemIds: string[], address: string, key: string | null) {
        const orderCode = `FE-${randomBytes(5).toString('hex').toUpperCase()}`;
        const requestHash = key ? hashRequest(itemIds, address) : null;

        try {
            return await withTransaction(async (client) => {
                // Tạo đơn trước tiên để giữ chỗ cho key
                const orderId = await orderRepository.create(
                    { userId, orderCode, address, idempotencyKey: key, requestHash }, client);

                const lines = await cartRepository.findForCheckout(userId, itemIds, client);
                if (lines.length !== itemIds.length) throw AppError.notFound('Cart item not found');

                for (const line of lines) {
                    if (!line.available) throw AppError.conflict('An item is no longer on sale');
                }

                for (const line of lines) {
                    const reserved = await productRepository.decrementStock(line.product_variant_id, line.quantity, client);
                    if (!reserved) throw AppError.conflict('Not enough stock');
                    await orderRepository.addItem(
                        { orderId, variantId: line.product_variant_id, quantity: line.quantity, unitPrice: line.unit_price }, client);
                }

                const order = await orderRepository.updateTotals(orderId, client);
                const removed = await cartRepository.deleteItems(userId, itemIds, client);
                if (removed !== itemIds.length) throw AppError.conflict('These items have already been checked out');
                return order;
            });
        } catch (error) {
            if (!key || !isUniqueViolation(error, 'orders_user_key_unique')) throw error;

            const existing = await orderRepository.findByIdempotencyKey(userId, key);
            if (!existing) throw error;
            const { request_hash, ...order } = existing;
            if (request_hash !== requestHash) {
                throw AppError.unprocessable('Idempotency-Key was already used with a different request');
            }
            return order;
        }
    },

    async list(userId: string, limit: number, after: string | null) {
        const rows = await orderRepository.findPageForUser(userId, limit + 1, after);
        const hasMore = rows.length > limit;
        const items = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? items[items.length - 1]!.id : null;
        return { items, pagination: { limit, has_more: hasMore, next_cursor: nextCursor } };
    },

    async getById(userId: string, orderId: string) {
        const order = await orderRepository.findByIdForUser(orderId, userId);
        if (!order) throw AppError.notFound('Order not found');
        const items = await orderRepository.findItemsDetail(orderId);
        return { ...order, items };
    },

    async cancel(userId: string, orderId: string) {
        const order = await orderRepository.findByIdForUser(orderId, userId);
        if (!order) throw AppError.notFound('Order not found');

        await withTransaction(async (client) => {
            if (!(await orderRepository.cancelIfUnpaid(orderId, client))) {
                throw AppError.conflict('Only unpaid orders can be cancelled');
            }
            await restock(orderId, client);
        });
        return orderRepository.findByIdForUser(orderId, userId);
    },
};