import { cartRepository } from '../repository/Cart';
import { AppError } from '../errors/AppError';
import { CartView } from '../model/Cart';

export const cartService = {
    async addItem(userId: string, variantId: string, quantity: number) {
        const cartId = await cartRepository.getOrCreateCartId(userId);
        const item = await cartRepository.upsertItem(cartId, variantId, quantity);
        if (!item) throw AppError.notFound('Product variant not found');
        return item;
    },

    async getCart(userId: string): Promise<CartView> {
        const rows = await cartRepository.findItemsByUserId(userId);
        return {
            items: rows.map(({ subtotal, ...item }) => item),
            subtotal: rows[0]?.subtotal ?? '0.00',
        };
    },

    async removeItem(userId: string, itemId: string): Promise<void> {
        const removed = await cartRepository.deleteItem(userId, itemId);
        if (!removed) throw AppError.notFound('Cart item not found');
    },

    async updateItem(userId: string, itemId: string, quantity: number) {
        const item = await cartRepository.updateItemQuantity(userId, itemId, quantity);
        if (!item) throw AppError.notFound('Cart item not found');
        return item;
    },
};