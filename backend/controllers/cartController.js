import pool from '../config/db.js';
import { toCartItem, toId } from '../utils/serializers.js';
import { HttpError, toInt } from '../utils/http.js';

const MAX_QTY = 99;

const loadCart = async (userId, db = pool) => {
  const { rows } = await db.query(
    `SELECT ci.id, ci.product_id, ci.quantity, p.name, p.price, p.image, p.category, p.in_stock
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
      WHERE ci.user_id = $1
      ORDER BY ci.created_at DESC, ci.id DESC`,
    [userId],
  );
  return rows.map(toCartItem);
};

export const getCart = async (req, res, next) => {
  try {
    res.json(await loadCart(req.user.id));
  } catch (error) {
    next(error);
  }
};

export const addToCart = async (req, res, next) => {
  try {
    const productId = toId(req.body.productId);
    if (!productId) throw new HttpError(400, 'A valid product is required.');
    const quantity = toInt(req.body.quantity, { min: 1, max: MAX_QTY, fallback: 1 });

    const product = await pool.query('SELECT in_stock FROM products WHERE id = $1', [productId]);
    if (!product.rows.length) throw new HttpError(404, 'That product no longer exists.');
    if (!product.rows[0].in_stock) throw new HttpError(400, 'Sorry, this product is out of stock.');

    await pool.query(
      `INSERT INTO cart_items (user_id, product_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET quantity = LEAST(cart_items.quantity + EXCLUDED.quantity, ${MAX_QTY})`,
      [req.user.id, productId, quantity],
    );
    res.status(201).json(await loadCart(req.user.id));
  } catch (error) {
    next(error);
  }
};

/** :id is the cart ROW id. quantity <= 0 removes the row. */
export const updateCartItem = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Cart item not found.');
    const quantity = toInt(req.body.quantity, { min: 0, max: MAX_QTY, fallback: NaN });
    if (Number.isNaN(quantity)) throw new HttpError(400, 'Quantity must be a number.');

    const result =
      quantity === 0
        ? await pool.query('DELETE FROM cart_items WHERE id = $1 AND user_id = $2', [id, req.user.id])
        : await pool.query('UPDATE cart_items SET quantity = $1 WHERE id = $2 AND user_id = $3', [quantity, id, req.user.id]);
    if (result.rowCount === 0) throw new HttpError(404, 'Cart item not found.');

    res.json(await loadCart(req.user.id));
  } catch (error) {
    next(error);
  }
};

export const removeFromCart = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Cart item not found.');
    await pool.query('DELETE FROM cart_items WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    res.json(await loadCart(req.user.id));
  } catch (error) {
    next(error);
  }
};

export const clearCart = async (req, res, next) => {
  try {
    await pool.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    res.json([]);
  } catch (error) {
    next(error);
  }
};

/**
 * Called right after login: merges the guest (localStorage) cart into the
 * user's saved cart. Unknown or out-of-stock products are skipped silently.
 */
export const mergeCart = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const guest = Array.isArray(req.body.guestCart) ? req.body.guestCart.slice(0, 100) : [];

    const wanted = new Map();
    for (const item of guest) {
      const id = toId(item?.id ?? item?.productId);
      if (!id) continue;
      const qty = toInt(item.quantity, { min: 1, max: MAX_QTY, fallback: 1 });
      wanted.set(id, Math.min(MAX_QTY, (wanted.get(id) || 0) + qty));
    }

    await client.query('BEGIN');
    if (wanted.size) {
      const valid = await client.query(
        'SELECT id FROM products WHERE id = ANY($1::int[]) AND in_stock = TRUE',
        [[...wanted.keys()]],
      );
      for (const { id } of valid.rows) {
        await client.query(
          `INSERT INTO cart_items (user_id, product_id, quantity)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, product_id)
           DO UPDATE SET quantity = LEAST(cart_items.quantity + EXCLUDED.quantity, ${MAX_QTY})`,
          [req.user.id, id, wanted.get(id)],
        );
      }
    }
    await client.query('COMMIT');
    res.json(await loadCart(req.user.id));
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
};
