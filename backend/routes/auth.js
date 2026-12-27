import { Router } from 'express';
import { register, login, me } from '../controllers/authController.js';
import { verifyToken } from '../middleware/auth.js';
import { validate, registerValidator, loginValidator } from '../utils/validators.js';

const router = Router();
router.post('/register', validate(registerValidator), register);
router.post('/login', validate(loginValidator), login);
router.get('/me', verifyToken, me);
export default router;
