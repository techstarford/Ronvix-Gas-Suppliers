import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { getProfile, updateProfile, changePassword, getUserOrders } from '../controllers/userController.js';
import { validate, profileValidator, passwordValidator } from '../utils/validators.js';

const router = Router();
router.use(verifyToken);
router.get('/profile', getProfile);
router.put('/profile', validate(profileValidator), updateProfile);
router.put('/password', validate(passwordValidator), changePassword);
router.get('/orders', getUserOrders);
export default router;
