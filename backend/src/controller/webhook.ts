import { Request, Response, NextFunction } from 'express';
import { paymentService } from '../service/payment';
import { AppError } from '../errors/AppError';
import { isValidSignature } from '../config/paymentGateway';
import { paymentWebhookSchema } from '../validation/paymentSchemas';
import { validate } from '../validation/validate';

export const webhookController = {
    async payment(req: Request, res: Response, next: NextFunction) {
        try {
            const signature = req.get('X-Signature') ?? '';
            if (!Buffer.isBuffer(req.body) || !isValidSignature(req.body, signature)) {
                throw AppError.unauthorized('Invalid signature');
            }
            const raw = req.body.toString('utf8');
            const checked = validate(paymentWebhookSchema, JSON.parse(raw));
            if (!checked.ok) throw AppError.badRequest('Validation failed', checked.errors);

            const result = await paymentService.handleWebhook(checked.data as any, raw);
            res.status(200).json({ success: true, data: { result } });
        } catch (error) {
            next(error);
        }
    },
}