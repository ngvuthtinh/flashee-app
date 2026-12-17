import { Router } from 'express';
import { adminController } from '../controller/admin';
import { protect, restrictTo } from '../middleware/auth';
import { validateBody } from '../middleware/validateBody';
import { adminProductController } from '../controller/adminProduct';
import { adminOrderController } from '../controller/adminOrder';
import { adminUserController } from '../controller/adminUser';
import { adminReportController } from '../controller/adminReport';
import { stockReceiptSchema, createProductSchema, updateProductSchema } from '../validation/adminSchemas';

const router = Router();

router.use(protect, restrictTo('ADMIN'));   

router.get('/variants', adminController.listVariants);
router.post('/variants/:id/receipts', validateBody(stockReceiptSchema), adminController.receiveStock);
router.post('/products', validateBody(createProductSchema), adminProductController.create);
router.get('/products/:id', adminProductController.getById);
router.put('/products/:id', validateBody(updateProductSchema), adminProductController.update);
router.delete('/products/:id', adminProductController.deactivate);
router.get('/orders', adminOrderController.list);
router.get('/orders/:id', adminOrderController.getById);
router.post('/orders/:id/ship', adminOrderController.ship);
router.post('/orders/:id/deliver', adminOrderController.deliver);
router.post('/orders/:id/cancel', adminOrderController.cancel);
router.post('/users/:id/ban', adminUserController.ban);
router.post('/users/:id/unban', adminUserController.unban);
router.get('/reports/revenue/daily', adminReportController.dailyRevenue);
router.get('/reports/revenue/products', adminReportController.productRevenue);

export default router;