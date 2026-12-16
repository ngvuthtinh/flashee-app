import { orderRepository } from "../repository/Order";
import { paymentRepository } from "../repository/Payment";
import { AppError } from "../errors/AppError";
import { withTransaction } from "../database/transaction";
import { restock } from './restock';
import { refundAtGateway } from '../config/paymentGateway';

export const paymentService = {
    async start(userId: string, orderId: string) {
        const order = await orderRepository.findByIdForUser(orderId, userId);
        if (!order) throw AppError.notFound('Order not found');
        if (order.status !== 'PENDING' || order.payment_status !== 'UNPAID') {
            throw AppError.conflict('This order cannot be paid');
        }
        return paymentRepository.findOrCreatePending(order.id, order.total_amount);
    },

    async handleWebhook(event: { payment_id: string; transaction_code: string; amount: string; status: 'SUCCEEDED' | 'FAILED' }, raw: string) {
        return withTransaction(async (client) => {
            const payment = await paymentRepository.findByIdForUpdate(event.payment_id, client);
            if (!payment) throw AppError.notFound('Payment not found');

            const record = {
                paymentId: payment.id, code: event.transaction_code,
                amount: event.amount, status: event.status, raw,
            };

            const isNew = await paymentRepository.addTransaction(record, client);
            if (!isNew) return 'duplicate';

            const applied = await paymentRepository.finish(record, client);
            if (!applied) return 'ignored';          // sai số tiền, hoặc đã xử lý xong

            if (event.status === 'SUCCEEDED' && !(await orderRepository.markPaid(payment.order_id, client))) {
                await orderRepository.markPaidAfterCancel(payment.order_id, client);
            }
            return 'processed';
        });
    },

    async refund(orderId: string) {
        // 1. Đơn đang PAID thì huỷ và trả kho
        await withTransaction(async (client) => {
            if (await orderRepository.cancelIfPaid(orderId, client)) await restock(orderId, client);
        });

        const order = await orderRepository.findById(orderId);
        if (!order) throw AppError.notFound('Order not found');
        if (order.payment_status === 'REFUNDED') return order;            // đã hoàn rồi
        if (order.status !== 'CANCELLED' || order.payment_status !== 'PAID') {
            throw AppError.conflict('This order has nothing to refund');
        }

        const payment = await paymentRepository.findSucceeded(orderId);
        if (!payment) return (await orderRepository.findById(orderId))!;  // request khác vừa hoàn xong

        // 2. Gọi cổng, NGOÀI transaction
        const refund = await refundAtGateway(payment.id, payment.amount);

        // 3. Ghi nhận
        await withTransaction(async (client) => {
            await paymentRepository.addTransaction({
                paymentId: payment.id, code: refund.code, amount: payment.amount,
                status: 'REFUNDED', raw: JSON.stringify(refund),
            }, client);
            if (await paymentRepository.markRefunded(payment.id, client)) {
                await orderRepository.markRefunded(orderId, client);
            }
        });
        return (await orderRepository.findById(orderId))!;
    },
};