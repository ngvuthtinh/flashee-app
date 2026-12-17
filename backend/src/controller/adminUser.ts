import { Request, Response, NextFunction } from 'express';
import { adminUserService } from '../service/adminUser';
import { isUuid } from '../validation/productSchemas';
import { AppError } from '../errors/AppError';

function userId(req: Request): string {
    const id = req.params['id'];
    if (typeof id !== 'string' || !isUuid(id)) throw AppError.notFound('User not found');
    return id;
}

export const adminUserController = {
    async ban(req: Request, res: Response, next: NextFunction) {
        try {
            const user = await adminUserService.ban(userId(req));
            res.status(200).json({ success: true, data: { user } });
        } catch (error) {
            next(error);
        }
    },

    async unban(req: Request, res: Response, next: NextFunction) {
        try {
            await adminUserService.unban(userId(req));
            res.status(204).end();
        } catch (error) {
            next(error);
        }
    },
};