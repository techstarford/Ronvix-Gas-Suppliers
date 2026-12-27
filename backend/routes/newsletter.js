import { Router } from 'express';
import { subscribe } from '../controllers/newsletterController.js';
import { validate, newsletterValidator } from '../utils/validators.js';

const router = Router();
router.post('/subscribe', validate(newsletterValidator), subscribe);
export default router;
