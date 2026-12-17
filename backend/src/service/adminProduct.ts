import { withTransaction } from '../database/transaction';
import { isUniqueViolation } from '../database/errors';
import { AppError } from '../errors/AppError';
import { productRepository } from '../repository/Product';
import { NewProduct, ProductUpdate, CreatedVariant } from '../model/Product';

export const adminProductService = {
    async create(data: NewProduct) {
        try {
            return await withTransaction(async (client) => {
                const product = await productRepository.createProduct(data.name, data.description, client);

                const variants: CreatedVariant[] = [];
                for (const variant of data.variants) {
                    variants.push(await productRepository.createVariant(product.id, variant, client));
                }

                return { ...product, variants };
            });
        } catch (error) {
            if (isUniqueViolation(error, 'product_variants_sku_key')) {
                throw AppError.conflict('SKU already exists');
            }
            if (isUniqueViolation(error, 'product_variants_product_color_size_key')) {
                throw AppError.conflict('Two variants have the same color and size');
            }
            throw error;  
        }
    },

    async getById(id: string) {
        const product = await productRepository.findByIdIncludingInactive(id);
        if (!product) throw AppError.notFound('Product not found');
        return product;
    },

    async update(id: string, data: ProductUpdate) {
        const product = await productRepository.updateProduct(id, data);
        if (!product) throw AppError.notFound('Product not found');
        return product;
    },

    async deactivate(id: string) {
        const found = await productRepository.deactivateProduct(id);
        if (!found) throw AppError.notFound('Product not found');
    },
};