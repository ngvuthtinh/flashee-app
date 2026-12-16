import { Router } from 'express';
import { adminController } from '../controller/admin';
import { protect, restrictTo } from '../middleware/auth';
import { validateBody } from '../middleware/validateBody';
import { stockReceiptSchema } from '../validation/adminSchemas';

const router = Router();

router.use(protect, restrictTo('ADMIN'));   

router.get('/variants', adminController.listVariants);
router.post('/variants/:id/receipts', validateBody(stockReceiptSchema), adminController.receiveStock);

export default router;