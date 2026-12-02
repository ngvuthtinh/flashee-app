import { Request, Response, NextFunction } from 'express';
import { cartService } from '../service/cart';
import { isUuid } from '../validation/productSchemas';
import { AppError } from '../errors/AppError';

function readItemId(req: Request): string {
    const id = req.params['id'];
    if (typeof id !== 'string' || !isUuid(id)) throw AppError.notFound('Cart item not found');
    return id;
}

export const cartController = {
    async addItem(req: Request, res: Response, next: NextFunction) {
        try {
            const { product_variant_id, quantity } = req.body;
            const item = await cartService.addItem(req.user!.userId, product_variant_id, quantity);
            res.status(201).json({ success: true, data: { item } });
        } catch (error) {
            next(error);
        }
    },

    async getCart(req: Request, res: Response, next: NextFunction) {
        try {
            const cart = await cartService.getCart(req.user!.userId);
            res.status(200).json({ success: true, data: cart });
        } catch (error) {
            next(error);
        }
    },

    async updateItem(req: Request, res: Response, next: NextFunction) {
        try {
            const item = await cartService.updateItem(req.user!.userId, readItemId(req), req.body.quantity);
            res.status(200).json({ success: true, data: { item } });
        } catch (error) {
            next(error);
        }
    },

    async removeItem(req: Request, res: Response, next: NextFunction) {
        try {
            await cartService.removeItem(req.user!.userId, readItemId(req));
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    },
};