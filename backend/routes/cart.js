import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { getCart, addToCart, updateCartItem, removeFromCart, clearCart, mergeCart } from '../controllers/cartController.js';

const router = Router();
router.use(verifyToken);
router.get('/', getCart);
router.post('/', addToCart);
router.post('/merge', mergeCart);
router.delete('/', clearCart); // must stay before '/:id'
router.put('/:id', updateCartItem);
router.delete('/:id', removeFromCart);
export default router;
