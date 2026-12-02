import { Router } from 'express';
import { cartController } from '../controller/cart';
import { validateBody } from '../middleware/validateBody';
import { addCartItemSchema, updateCartItemSchema } from '../validation/cartSchemas';
import { protect } from '../middleware/auth';

const router  = Router();

router.post('/items', protect, validateBody(addCartItemSchema), cartController.addItem);
router.get('/', protect, cartController.getCart);
router.patch('/items/:id', protect, validateBody(updateCartItemSchema), cartController.updateItem);
router.delete('/items/:id', protect, cartController.removeItem);

export default router;