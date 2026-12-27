import pool from '../config/db.js';
import { toProduct, toId, PRODUCT_COLUMNS } from '../utils/serializers.js';
import { HttpError, toInt, likePattern } from '../utils/http.js';

/**
 * GET /api/products
 * Optional query: category, search, popular=true, inStock=true, limit (1-500)
 * Always returns an array.
 */
export const getProducts = async (req, res, next) => {
  try {
    const { category, search, popular, inStock } = req.query;
    const where = [];
    const params = [];

    if (category && category !== 'all') {
      params.push(String(category));
      where.push(`LOWER(category) = LOWER($${params.length})`);
    }
    if (search) {
      params.push(likePattern(String(search).slice(0, 100)));
      const n = params.length;
      where.push(`(name ILIKE $${n} OR category ILIKE $${n} OR brand ILIKE $${n})`);
    }
    if (inStock === 'true') where.push('in_stock = TRUE');

    const order =
      popular === 'true'
        ? 'reviews_count DESC, rating DESC, id ASC'
        : 'id ASC';
    const limit = toInt(req.query.limit, { min: 1, max: 500, fallback: 500 });
    params.push(limit);

    const { rows } = await pool.query(
      `SELECT ${PRODUCT_COLUMNS} FROM products
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY ${order}
        LIMIT $${params.length}`,
      params,
    );
    res.json(rows.map(toProduct));
  } catch (error) {
    next(error);
  }
};

export const getProductById = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw new HttpError(404, 'Product not found.');
    const { rows } = await pool.query(`SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = $1`, [id]);
    if (!rows.length) throw new HttpError(404, 'Product not found.');
    res.json(toProduct(rows[0]));
  } catch (error) {
    next(error);
  }
};
