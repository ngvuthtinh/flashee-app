import { Request, Response, NextFunction } from 'express';
import { orderService } from '../service/order';
import { AppError } from '../errors/AppError';
import { parsePagination, isUuid } from '../validation/productSchemas';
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

    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const { limit, after } = parsePagination(req.query);
            const data = await orderService.list(req.user!.userId, limit, after);
            res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const orderId = req.params['id'];
            if (typeof orderId !== 'string' || !isUuid(orderId)) throw AppError.notFound('Order not found');
            const order = await orderService.getById(req.user!.userId, orderId);
            res.status(200).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },

    async cancel(req: Request, res: Response, next: NextFunction) {
        try {
            const orderId = req.params['id'];
            if (typeof orderId !== 'string' || !isUuid(orderId)) throw AppError.notFound('Order not found');
            const order = await orderService.cancel(req.user!.userId, orderId);
            res.status(200).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },
}