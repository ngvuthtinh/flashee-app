import { Request, Response, NextFunction } from 'express';
import { orderService } from '../service/order';
import { AppError } from '../errors/AppError';

export const orderController = {
    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const { cart_item_ids, shipping_address } = req.body;
            const key = req.get('Idempotency-Key') ?? null;
            if (key !== null && (key.length === 0 || key.length > 255)) {
                throw AppError.badRequest('Invalid Idempotency-Key');
            }
            const order = await orderService.checkout(req.user!.userId, cart_item_ids, shipping_address, key);
            res.status(201).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },
}