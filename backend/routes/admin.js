import { Router } from 'express';
import { verifyToken, isAdmin } from '../middleware/auth.js';
import {
  getStats, getAllProducts, createProduct, updateProduct, setProductStock, deleteProduct,
  getAllOrders, updateOrder, getAllUsers, updateUser, deleteUser,
} from '../controllers/adminController.js';
import { validate, productValidator, orderStatusValidator } from '../utils/validators.js';

const router = Router();
// Every admin route needs a valid login AND the admin role (checked in the database)
router.use(verifyToken, isAdmin);

router.get('/stats', getStats);

router.get('/products', getAllProducts);
router.post('/products', validate(productValidator), createProduct);
router.put('/products/:id', validate(productValidator), updateProduct);
router.patch('/products/:id/stock', setProductStock);
router.delete('/products/:id', deleteProduct);

router.get('/orders', getAllOrders);
router.put('/orders/:id', validate(orderStatusValidator), updateOrder);

router.get('/users', getAllUsers);
router.put('/users/:id', updateUser);
router.delete('/users/:id', deleteUser);

export default router;
