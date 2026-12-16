import { Router } from 'express';
import { adminController } from '../controller/admin';
import { protect, restrictTo } from '../middleware/auth';
import { validateBody } from '../middleware/validateBody';
import { adminProductController } from '../controller/adminProduct';
import { stockReceiptSchema, createProductSchema, updateProductSchema } from '../validation/adminSchemas';

const router = Router();

router.use(protect, restrictTo('ADMIN'));   

router.get('/variants', adminController.listVariants);
router.post('/variants/:id/receipts', validateBody(stockReceiptSchema), adminController.receiveStock);
router.post('/products', validateBody(createProductSchema), adminProductController.create);
router.put('/products/:id', validateBody(updateProductSchema), adminProductController.update);
router.delete('/products/:id', adminProductController.deactivate);

export default router;