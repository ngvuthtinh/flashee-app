import { Router } from 'express';
import { orderController } from '../controller/order'; 
import { validateBody } from '../middleware/validateBody';
import { createOrderSchema } from '../validation/orderSchemas';
import { protect } from '../middleware/auth';

const router = Router();

router.post('/', protect, validateBody(createOrderSchema), orderController.create);
 
export default router;