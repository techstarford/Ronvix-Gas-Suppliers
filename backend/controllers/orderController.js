import pool from '../config/db.js';
import { toId } from '../utils/serializers.js';
import { fetchOrders } from '../utils/orders.js';
import { HttpError, toInt } from '../utils/http.js';

const PAYMENT_METHODS = ['cash_on_delivery', 'mobile_money'];
const PHONE_RE = /^[0-9+()\s-]{7,20}$/;

/**
 * POST /api/orders   (login required)
 * body: { shipping_address, contact_phone, payment_method?, notes?, items? }
 *
 * - If `items` ([{productId, quantity}]) is sent, those are ordered ("buy now").
 * - Otherwise the user's saved cart is ordered, and the cart is emptied.
 * Prices ALWAYS come from the database, never from the browser.
 */
export const createOrder = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const address = String(req.body.shipping_address ?? '').trim();
    const phone = String(req.body.contact_phone ?? '').trim();
    const method = req.body.payment_method || 'cash_on_delivery';
    const notes = req.body.notes ? String(req.body.notes).trim().slice(0, 500) : null;

    if (address.length < 5 || address.length > 500) throw new HttpError(400, 'Please enter a delivery address.');
    if (!PHONE_RE.test(phone)) throw new HttpError(400, 'Please enter a valid contact phone number.');
    if (!PAYMENT_METHODS.includes(method)) throw new HttpError(400, 'Unsupported payment method.');

    await client.query('BEGIN');

    // 1. Work out what is being ordered
    let lines = new Map(); // productId -> quantity
    const fromCart = !(Array.isArray(req.body.items) && req.body.items.length);

    if (fromCart) {
      const { rows } = await client.query('SELECT product_id, quantity FROM cart_items WHERE user_id = $1', [req.user.id]);
      rows.forEach((r) => lines.set(r.product_id, r.quantity));
    } else {
      for (const item of req.body.items.slice(0, 50)) {
        const id = toId(item?.productId ?? item?.id);
        if (!id) throw new HttpError(400, 'One of the items is invalid.');
        const qty = toInt(item.quantity, { min: 1, max: 99, fallback: 1 });
        lines.set(id, Math.min(99, (lines.get(id) || 0) + qty));
      }
    }
    if (lines.size === 0) throw new HttpError(400, 'Your cart is empty.');

    // 2. Look the products up (real prices, real availability)
    const { rows: products } = await client.query(
      'SELECT id, name, price, in_stock FROM products WHERE id = ANY($1::int[])',
      [[...lines.keys()]],
    );
    const byId = new Map(products.map((p) => [p.id, p]));

    let total = 0;
    for (const [id, qty] of lines) {
      const p = byId.get(id);
      if (!p) throw new HttpError(400, 'A product in your order is no longer available.');
      if (!p.in_stock) throw new HttpError(400, `"${p.name}" is out of stock. Please remove it and try again.`);
      total += p.price * qty;
    }

    // 3. Save the order
    const orderResult = await client.query(
      `INSERT INTO orders (user_id, total_amount, status, payment_status, payment_method, shipping_address, contact_phone, notes)
       VALUES ($1, $2, 'pending', 'pending', $3, $4, $5, $6)
       RETURNING id`,
      [req.user.id, total, method, address, phone, notes],
    );
    const orderId = orderResult.rows[0].id;

    for (const [id, qty] of lines) {
      const p = byId.get(id);
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, price_at_time)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, id, p.name, qty, p.price],
      );
    }

    if (fromCart) await client.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);

    // Remember the address / phone for next time if the profile has none
    await client.query(
      `UPDATE users SET address = COALESCE(NULLIF(address, ''), $1), phone = COALESCE(NULLIF(phone, ''), $2) WHERE id = $3`,
      [address, phone, req.user.id],
    );

    await client.query('COMMIT');

    const [order] = await fetchOrders({ orderId });
    res.status(201).json(order);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
};

export const getMyOrders = async (req, res, next) => {
  try {
    res.json(await fetchOrders({ userId: req.user.id }));
  } catch (error) {
    next(error);
  }
};

export const getOrderById = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Order not found.');
    // Admins may open any order; customers only their own
    const [order] = await fetchOrders({ orderId: id, userId: req.user.role === 'admin' ? undefined : req.user.id });
    if (!order) throw new HttpError(404, 'Order not found.');
    res.json(order);
  } catch (error) {
    next(error);
  }
};

/** Customers can cancel their own order while it is still pending. */
export const cancelOrder = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Order not found.');
    const { rowCount } = await pool.query(
      `UPDATE orders SET status = 'cancelled', updated_at = NOW()
        WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
      [id, req.user.id],
    );
    if (!rowCount) throw new HttpError(400, 'This order can no longer be cancelled.');
    const [order] = await fetchOrders({ orderId: id });
    res.json(order);
  } catch (error) {
    next(error);
  }
};
