import { PoolClient } from 'pg';
import { orderRepository } from '../repository/Order';
import { productRepository } from '../repository/Product';

export async function restock(orderId: string, client: PoolClient): Promise<void> {
    for (const item of await orderRepository.findItems(orderId, client)) {
        await productRepository.incrementStock(item.product_variant_id, item.quantity, client);
    }
}