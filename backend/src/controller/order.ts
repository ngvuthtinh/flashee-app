import { Request, Response, NextFunction } from 'express';
import { orderService } from "../service/Order";

export const orderController = {
    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const { cart_item_ids, shipping_address } = req.body;
            const order = await orderService.checkout(req.user!.userId, cart_item_ids, shipping_address);
            res.status(201).json({ success: true, data: { order } });
        } catch (error) {
            next(error);
        }
    },
}