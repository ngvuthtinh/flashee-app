import { Router } from 'express';
import { orderController } from '../controller/order'; 
import { paymentController } from '../controller/payment';
import { validateBody } from '../middleware/validateBody';
import { createOrderSchema } from '../validation/orderSchemas';
import { protect, restrictTo } from '../middleware/auth';

const router = Router();

router.post('/', protect, validateBody(createOrderSchema), orderController.create);
router.post('/:id/payments', protect, paymentController.start);
router.get('/', protect, orderController.list);
router.get('/:id', protect, orderController.getById);
router.post('/:id/cancel', protect, orderController.cancel);
router.post('/:id/refund', protect, restrictTo('ADMIN'), paymentController.refund);

export default router;