import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { createOrder, getMyOrders, getOrderById, cancelOrder } from '../controllers/orderController.js';

const router = Router();
router.use(verifyToken);
router.post('/', createOrder);
router.get('/', getMyOrders);
router.get('/:id', getOrderById);
router.put('/:id/cancel', cancelOrder);
export default router;
