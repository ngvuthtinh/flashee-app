import { Router } from 'express';
import { orderController } from '../controller/order'; 
import { paymentController } from '../controller/payment';
import { validateBody } from '../middleware/validateBody';
import { createOrderSchema } from '../validation/orderSchemas';
import { protect } from '../middleware/auth';

const router = Router();

router.post('/', protect, validateBody(createOrderSchema), orderController.create);
router.post('/:id/payments', protect, paymentController.start);

export default router;