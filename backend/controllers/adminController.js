import bcrypt from 'bcrypt';
import pool from '../config/db.js';
import { toProduct, toUser, toId, PRODUCT_COLUMNS } from '../utils/serializers.js';
import { fetchOrders } from '../utils/orders.js';
import { HttpError } from '../utils/http.js';

/* ---------------------------------- stats --------------------------------- */
export const getStats = async (req, res, next) => {
  try {
    const [products, orders, customers, revenue, pending, outOfStock] = await Promise.all([
      pool.query('SELECT COUNT(*) AS n FROM products'),
      pool.query('SELECT COUNT(*) AS n FROM orders'),
      pool.query(`SELECT COUNT(*) AS n FROM users WHERE role = 'user'`),
      // Revenue = money actually received or delivered, never cancelled orders
      pool.query(
        `SELECT COALESCE(SUM(total_amount), 0) AS n FROM orders
          WHERE status <> 'cancelled' AND (payment_status = 'paid' OR status = 'delivered')`,
      ),
      pool.query(`SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'`),
      pool.query('SELECT COUNT(*) AS n FROM products WHERE in_stock = FALSE'),
    ]);
    res.json({
      totalProducts: products.rows[0].n,
      totalOrders: orders.rows[0].n,
      totalCustomers: customers.rows[0].n,
      totalRevenue: revenue.rows[0].n,
      pendingOrders: pending.rows[0].n,
      outOfStock: outOfStock.rows[0].n,
      recentOrders: await fetchOrders({ limit: 8 }),
    });
  } catch (error) {
    next(error);
  }
};

/* -------------------------------- products -------------------------------- */
const productValues = (b) => [
  String(b.name).trim(),
  b.description ? String(b.description).trim() : null,
  Number(b.price),
  b.oldPrice ? Number(b.oldPrice) : null,
  b.image ? String(b.image).trim() : null,
  String(b.category).trim(),
  b.brand ? String(b.brand).trim() : null,
  b.rating ? Number(b.rating) : 0,
  Number.isFinite(Number(b.reviews)) ? Math.max(0, Math.trunc(Number(b.reviews))) : 0,
  b.inStock === undefined ? true : b.inStock === true || b.inStock === 'true',
  b.badge ? String(b.badge).trim() : null,
];

export const getAllProducts = async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY id DESC`);
    res.json(rows.map(toProduct));
  } catch (error) {
    next(error);
  }
};

export const createProduct = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `INSERT INTO products (name, description, price, old_price, image, category, brand, rating, reviews_count, in_stock, badge)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING ${PRODUCT_COLUMNS}`,
      productValues(req.body),
    );
    res.status(201).json(toProduct(rows[0]));
  } catch (error) {
    next(error);
  }
};

export const updateProduct = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Product not found.');
    const { rows } = await pool.query(
      `UPDATE products SET name=$1, description=$2, price=$3, old_price=$4, image=$5, category=$6,
              brand=$7, rating=$8, reviews_count=$9, in_stock=$10, badge=$11, updated_at=NOW()
        WHERE id=$12
        RETURNING ${PRODUCT_COLUMNS}`,
      [...productValues(req.body), id],
    );
    if (!rows.length) throw new HttpError(404, 'Product not found.');
    res.json(toProduct(rows[0]));
  } catch (error) {
    next(error);
  }
};

/** Quick toggle from the products table. */
export const setProductStock = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id || typeof req.body.inStock !== 'boolean') throw new HttpError(400, 'inStock (true/false) is required.');
    const { rows } = await pool.query(
      `UPDATE products SET in_stock = $1, updated_at = NOW() WHERE id = $2 RETURNING ${PRODUCT_COLUMNS}`,
      [req.body.inStock, id],
    );
    if (!rows.length) throw new HttpError(404, 'Product not found.');
    res.json(toProduct(rows[0]));
  } catch (error) {
    next(error);
  }
};

export const deleteProduct = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Product not found.');
    // Past orders keep their own copy of the name and price, so deleting is safe.
    const { rowCount } = await pool.query('DELETE FROM products WHERE id = $1', [id]);
    if (!rowCount) throw new HttpError(404, 'Product not found.');
    res.json({ message: 'Product deleted.' });
  } catch (error) {
    next(error);
  }
};

/* --------------------------------- orders --------------------------------- */
export const getAllOrders = async (req, res, next) => {
  try {
    res.json(await fetchOrders({ status: req.query.status || undefined, limit: 500 }));
  } catch (error) {
    next(error);
  }
};

export const updateOrder = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Order not found.');
    const { status, payment_status: paymentStatus } = req.body;
    if (!status && !paymentStatus) throw new HttpError(400, 'Nothing to update.');

    const { rowCount } = await pool.query(
      `UPDATE orders SET status = COALESCE($1, status), payment_status = COALESCE($2, payment_status), updated_at = NOW()
        WHERE id = $3`,
      [status ?? null, paymentStatus ?? null, id],
    );
    if (!rowCount) throw new HttpError(404, 'Order not found.');
    const [order] = await fetchOrders({ orderId: id });
    res.json(order);
  } catch (error) {
    next(error);
  }
};

/* ---------------------------------- users --------------------------------- */
export const getAllUsers = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.address, u.role, u.created_at,
              COUNT(o.id) AS orders_count
         FROM users u
         LEFT JOIN orders o ON o.user_id = u.id
        GROUP BY u.id
        ORDER BY u.created_at DESC`,
    );
    res.json(rows.map((r) => ({ ...toUser(r), ordersCount: r.orders_count })));
  } catch (error) {
    next(error);
  }
};

export const updateUser = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'User not found.');
    const { name, role, password } = req.body;

    if (role !== undefined && !['user', 'admin'].includes(role)) throw new HttpError(400, 'Role must be user or admin.');
    if (id === req.user.id && role && role !== req.user.role) {
      throw new HttpError(400, 'You cannot change your own role.');
    }
    if (password !== undefined && (typeof password !== 'string' || password.length < 8 || password.length > 72)) {
      throw new HttpError(400, 'Password must be between 8 and 72 characters.');
    }
    if (name !== undefined && String(name).trim().length < 2) throw new HttpError(400, 'Name is too short.');

    const hash = password ? await bcrypt.hash(password, 12) : null;
    const { rows } = await pool.query(
      `UPDATE users SET name = COALESCE($1, name), role = COALESCE($2, role),
              password = COALESCE($3, password), updated_at = NOW()
        WHERE id = $4
        RETURNING id, name, email, phone, address, role, created_at`,
      [name ? String(name).trim() : null, role ?? null, hash, id],
    );
    if (!rows.length) throw new HttpError(404, 'User not found.');
    res.json(toUser(rows[0]));
  } catch (error) {
    next(error);
  }
};

export const deleteUser = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'User not found.');
    if (id === req.user.id) throw new HttpError(400, 'You cannot delete your own account.');
    const { rows } = await pool.query('SELECT role FROM users WHERE id = $1', [id]);
    if (!rows.length) throw new HttpError(404, 'User not found.');
    if (rows[0].role === 'admin') throw new HttpError(400, 'Demote this admin to a normal user before deleting.');
    await pool.query('DELETE FROM users WHERE id = $1', [id]);
    res.json({ message: 'User deleted.' });
  } catch (error) {
    next(error);
  }
};
