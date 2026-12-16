import { Request, Response, NextFunction } from 'express';
import { paymentService } from '../service/payment';
import { isUuid } from '../validation/productSchemas';
import { AppError } from '../errors/AppError';

export const paymentController = {
    async start(req: Request, res: Response, next: NextFunction) {
        try {
            const orderId = req.params['id'];
            if (typeof orderId !== 'string' || !isUuid(orderId)) {
                throw AppError.notFound('Order not found');
            }

            const payment = await paymentService.start(req.user!.userId, orderId);
            res.status(201).json({ success: true, data: { payment } });
        } catch (error) {
            next(error);
        }
    },

    async refund(req: Request, res: Response, next: NextFunction) {
        try {
            const orderId = req.params['id'];
            if (typeof orderId !== 'string' || !isUuid(orderId)) throw AppError.notFound('Order not found');
            const order = await paymentService.refund(orderId);
            res.status(200).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },
}