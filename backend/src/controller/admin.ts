import { Request, Response, NextFunction } from 'express';
import { inventoryService } from '../service/inventory';
import { isUuid, parsePagination } from '../validation/productSchemas';
import { AppError } from '../errors/AppError';

export const adminController = {
    async listVariants(req: Request, res: Response, next: NextFunction) {
        try {
            const { limit, after } = parsePagination(req.query);
            const data = await inventoryService.list(limit, after);
            res.status(200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },

    async receiveStock(req: Request, res: Response, next: NextFunction) {
        try {
            const variantId = req.params['id'];
            if (typeof variantId !== 'string' || !isUuid(variantId)) {
                throw AppError.notFound('Product variant not found');
            }
            const { quantity, reference } = req.body;
            const data = await inventoryService.receive({
                variantId, quantity, reference, adminId: req.user!.userId,
            });
            res.status(data.applied ? 201 : 200).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    },
};