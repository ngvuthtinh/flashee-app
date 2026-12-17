import { Request, Response, NextFunction } from 'express';
import { adminOrderService } from '../service/adminOrder';
import { parseOrderFilter } from '../validation/adminSchemas';
import { isUuid, parsePagination } from '../validation/productSchemas';
import { AppError } from '../errors/AppError';

function orderId(req: Request): string {
    const id = req.params['id'];
    if (typeof id !== 'string' || !isUuid(id)) throw AppError.notFound('Order not found');
    return id;
}

export const adminOrderController = {
    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const { limit, after } = parsePagination(req.query);
            const filter = parseOrderFilter(req.query);
            const data = await adminOrderService.list(filter, limit, after);
            res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const order = await adminOrderService.getById(orderId(req));
            res.status(200).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },

    async ship(req: Request, res: Response, next: NextFunction) {
        try {
            const order = await adminOrderService.ship(orderId(req));
            res.status(200).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },

    async deliver(req: Request, res: Response, next: NextFunction) {
        try {
            const order = await adminOrderService.deliver(orderId(req));
            res.status(200).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },

    async cancel(req: Request, res: Response, next: NextFunction) {
        try {
            const order = await adminOrderService.cancel(orderId(req));
            res.status(200).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },
};