import { withTransaction } from "../database/transaction";
import { cartRepository } from "../repository/Cart";
import { randomBytes } from "node:crypto";
import { AppError } from "../errors/AppError";
import { productRepository } from "../repository/Product";
import { orderRepository } from "../repository/Order";

export const orderService = {
    async checkout(userId: string, itemIds: string[], address: string) {
        const orderCode = `FE-${randomBytes(5).toString('hex').toUpperCase()}`; 

        return withTransaction(async (client) => {
            const lines = await cartRepository.findForCheckout(userId, itemIds, client);
            if (lines.length !== itemIds.length) throw AppError.notFound('Cart item not found');

            for (const line of lines) {
                if (!line.available) throw AppError.conflict('An item is no longer on sale');
            }

            const orderId = await orderRepository.create(userId, orderCode, address, client);
            for (const line of lines) {
                const reserved = await productRepository.decrementStock(line.product_variant_id, line.quantity, client);
                if (!reserved) throw AppError.conflict('Not enough stock');
                await orderRepository.addItem(orderId, line.product_variant_id, line.quantity, line.unit_price, client);
            }

            const order = await orderRepository.updateTotals(orderId, client);
            await cartRepository.deleteItems(userId, itemIds, client);
            return order;
        });
    },
};