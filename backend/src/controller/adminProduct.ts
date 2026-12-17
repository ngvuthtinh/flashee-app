import { Request, Response, NextFunction } from 'express';
import { adminProductService } from '../service/adminProduct';
import { isUuid } from '../validation/productSchemas';
import { AppError } from '../errors/AppError';
import { NewVariant } from '../model/Product';

function productId(req: Request): string {
    const id = req.params['id'];
    if (typeof id !== 'string' || !isUuid(id)) throw AppError.notFound('Product not found');
    return id;
}

export const adminProductController = {
    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const { name, description, variants } = req.body;
            const data = await adminProductService.create({
                name,
                description: description ?? null,
                variants: (variants as NewVariant[]).map((v) => ({
                    sku: v.sku,
                    price: v.price,
                    stock_quantity: v.stock_quantity,
                    color: v.color ?? null,
                    size: v.size ?? null,
                })),
            });
            res.status(201).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const product = await adminProductService.getById(productId(req));
            res.status(200).json({ success: true, data: { product } });
        } catch (error) {
            next(error);
        }
    },

    async update(req: Request, res: Response, next: NextFunction) {
        try {
            const { name, description, is_active } = req.body;
            const data = await adminProductService.update(productId(req), {
                name,
                description: description ?? null,
                is_active: is_active ?? null,
            });
            res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },

    async deactivate(req: Request, res: Response, next: NextFunction) {
        try {
            await adminProductService.deactivate(productId(req));
            res.status(204).end();
        } catch (error) {
            next(error);
        }
    },
};