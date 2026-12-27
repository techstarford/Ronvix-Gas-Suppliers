import pool from '../config/db.js';
import { toWishlistItem, toId } from '../utils/serializers.js';
import { HttpError } from '../utils/http.js';

const loadWishlist = async (userId) => {
  const { rows } = await pool.query(
    `SELECT w.id, w.product_id, p.name, p.price, p.old_price, p.image, p.category, p.in_stock
       FROM wishlist w
       JOIN products p ON p.id = w.product_id
      WHERE w.user_id = $1
      ORDER BY w.created_at DESC, w.id DESC`,
    [userId],
  );
  return rows.map(toWishlistItem);
};

export const getWishlist = async (req, res, next) => {
  try {
    res.json(await loadWishlist(req.user.id));
  } catch (error) {
    next(error);
  }
};

export const addToWishlist = async (req, res, next) => {
  try {
    const productId = toId(req.body.productId);
    if (!productId) throw new HttpError(400, 'A valid product is required.');
    const exists = await pool.query('SELECT 1 FROM products WHERE id = $1', [productId]);
    if (!exists.rows.length) throw new HttpError(404, 'That product no longer exists.');

    await pool.query(
      `INSERT INTO wishlist (user_id, product_id) VALUES ($1, $2)
       ON CONFLICT (user_id, product_id) DO NOTHING`,
      [req.user.id, productId],
    );
    res.status(201).json(await loadWishlist(req.user.id));
  } catch (error) {
    next(error);
  }
};

/** :productId is the PRODUCT id */
export const removeFromWishlist = async (req, res, next) => {
  try {
    const productId = toId(req.params.productId);
    if (!productId) throw new HttpError(404, 'Item not found.');
    await pool.query('DELETE FROM wishlist WHERE user_id = $1 AND product_id = $2', [req.user.id, productId]);
    res.json(await loadWishlist(req.user.id));
  } catch (error) {
    next(error);
  }
};
