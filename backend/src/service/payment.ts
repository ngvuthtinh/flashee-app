import { orderRepository } from "../repository/Order";
import { paymentRepository } from "../repository/Payment";
import { AppError } from "../errors/AppError";
import { withTransaction } from "../database/transaction";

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
};