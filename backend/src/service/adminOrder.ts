import { withTransaction } from '../database/transaction';
import { AppError } from '../errors/AppError';
import { orderRepository } from '../repository/Order';
import { restock } from './restock';

// Gọi khi UPDATE không khớp row nào: đơn không tồn tại thì 404, còn lại là sai trạng thái thì 409.
async function explainFailure(orderId: string, message: string): Promise<never> {
    const order = await orderRepository.findById(orderId);
    if (!order) throw AppError.notFound('Order not found');
    throw AppError.conflict(message);
}

export const adminOrderService = {
    async list(filter: { status: string | null; fulfillmentStatus: string | null }, limit: number, after: string | null) {
        const rows = await orderRepository.findPage(filter, limit + 1, after);
        const hasMore = rows.length > limit;
        const items = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? items[items.length - 1]!.id : null;
        return { items, pagination: { limit, has_more: hasMore, next_cursor: nextCursor } };
    },

    async getById(orderId: string) {
        const order = await orderRepository.findWithCustomerById(orderId);
        if (!order) throw AppError.notFound('Order not found');
        const items = await orderRepository.findItemsDetail(orderId);
        return { ...order, items };
    },

    async ship(orderId: string) {
        if (!(await orderRepository.markShipped(orderId))) {
            return explainFailure(orderId, 'Only a paid order that has not been shipped can be shipped');
        }
        return (await orderRepository.findById(orderId))!;
    },

    async deliver(orderId: string) {
        if (!(await orderRepository.markDelivered(orderId))) {
            return explainFailure(orderId, 'Only a shipped order can be marked as delivered');
        }
        return (await orderRepository.findById(orderId))!;
    },

    async cancel(orderId: string) {
        const cancelled = await withTransaction(async (client) => {
            if (!(await orderRepository.cancelIfUnpaid(orderId, client))) return false;
            await restock(orderId, client);
            return true;
        });
        if (!cancelled) {
            return explainFailure(orderId, 'Only an unpaid order can be cancelled here; refund a paid order instead');
        }
        return (await orderRepository.findById(orderId))!;
    },
};