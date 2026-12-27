import pool from '../config/db.js';

export const toOrder = (row) => ({
  id: row.id,
  status: row.status,
  paymentStatus: row.payment_status,
  paymentMethod: row.payment_method,
  total: row.total_amount,
  shippingAddress: row.shipping_address,
  contactPhone: row.contact_phone,
  notes: row.notes,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  customerName: row.customer_name ?? null,
  customerEmail: row.customer_email ?? null,
  items: row.items || [],
});

/**
 * Loads orders with their items in one query.
 * filters: { userId, orderId, status, limit }
 */
export async function fetchOrders({ userId, orderId, status, limit = 200 } = {}, db = pool) {
  const where = [];
  const params = [];
  if (userId) { params.push(userId); where.push(`o.user_id = $${params.length}`); }
  if (orderId) { params.push(orderId); where.push(`o.id = $${params.length}`); }
  if (status) { params.push(status); where.push(`o.status = $${params.length}`); }
  params.push(limit);

  const { rows } = await db.query(
    `SELECT o.*, u.name AS customer_name, u.email AS customer_email,
            COALESCE(
              json_agg(
                json_build_object(
                  'id', oi.id,
                  'productId', oi.product_id,
                  'name', COALESCE(oi.product_name, p.name, 'Removed product'),
                  'quantity', oi.quantity,
                  'price', oi.price_at_time,
                  'image', p.image
                ) ORDER BY oi.id
              ) FILTER (WHERE oi.id IS NOT NULL),
              '[]'::json
            ) AS items
       FROM orders o
       LEFT JOIN users u        ON u.id = o.user_id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p     ON p.id = oi.product_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      GROUP BY o.id, u.name, u.email
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows.map(toOrder);
}
