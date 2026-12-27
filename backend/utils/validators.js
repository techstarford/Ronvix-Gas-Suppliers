import { body, validationResult } from 'express-validator';

/** Runs the validators and answers 400 with a readable message (and the full list). */
export const validate = (validations) => async (req, res, next) => {
  await Promise.all(validations.map((v) => v.run(req)));
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  const list = errors.array();
  res.status(400).json({ error: list[0].msg, errors: list.map((e) => ({ field: e.path, msg: e.msg })) });
};

export const registerValidator = [
  body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Please enter your full name'),
  body('email').trim().isEmail().withMessage('Please enter a valid email address').isLength({ max: 255 }),
  body('password')
    .isString().withMessage('Password is required')
    .isLength({ min: 8, max: 72 }).withMessage('Password must be between 8 and 72 characters'),
];

export const loginValidator = [
  body('email').trim().isEmail().withMessage('Please enter a valid email address'),
  body('password').isString().notEmpty().withMessage('Password is required'),
];

export const profileValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Name must be 2 to 120 characters'),
  body('phone').optional({ values: 'falsy' }).trim().matches(/^[0-9+()\s-]{7,20}$/).withMessage('Please enter a valid phone number'),
  body('address').optional({ values: 'falsy' }).trim().isLength({ max: 500 }).withMessage('Address is too long'),
];

export const passwordValidator = [
  body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
  body('newPassword').isString().isLength({ min: 8, max: 72 }).withMessage('New password must be between 8 and 72 characters'),
];

export const newsletterValidator = [
  body('email').trim().isEmail().withMessage('Please enter a valid email address').isLength({ max: 255 }),
];

const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'];
export { ORDER_STATUSES, PAYMENT_STATUSES };

export const productValidator = [
  body('name').trim().isLength({ min: 2, max: 200 }).withMessage('Product name is required'),
  body('price').isFloat({ min: 0 }).withMessage('Price must be a number (0 or more)'),
  body('oldPrice').optional({ values: 'falsy' }).isFloat({ min: 0 }).withMessage('Old price must be a number'),
  body('category').trim().notEmpty().withMessage('Category is required').isLength({ max: 80 }),
  body('brand').optional({ values: 'falsy' }).trim().isLength({ max: 80 }),
  body('image').optional({ values: 'falsy' }).trim().custom((v) => /^(\/|https?:\/\/)/.test(v))
    .withMessage('Image must be a path starting with / or a full http(s) URL'),
  body('rating').optional({ values: 'falsy' }).isFloat({ min: 0, max: 5 }).withMessage('Rating must be between 0 and 5'),
  body('badge').optional({ values: 'falsy' }).trim().isIn(['new', 'best-seller', 'discount']).withMessage('Badge must be new, best-seller or discount'),
];

export const orderStatusValidator = [
  body('status').optional().isIn(ORDER_STATUSES).withMessage(`Status must be one of: ${ORDER_STATUSES.join(', ')}`),
  body('payment_status').optional().isIn(PAYMENT_STATUSES).withMessage(`Payment status must be one of: ${PAYMENT_STATUSES.join(', ')}`),
];
