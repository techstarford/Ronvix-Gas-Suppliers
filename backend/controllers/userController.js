import bcrypt from 'bcrypt';
import pool from '../config/db.js';
import { config } from '../config/env.js';
import { toUser } from '../utils/serializers.js';
import { fetchOrders } from '../utils/orders.js';
import { HttpError } from '../utils/http.js';

export const getProfile = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email, phone, address, role, created_at FROM users WHERE id = $1',
      [req.user.id],
    );
    res.json(toUser(rows[0]));
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const { name, phone, address } = req.body;
    const { rows } = await pool.query(
      `UPDATE users SET
         name       = COALESCE($1, name),
         phone      = CASE WHEN $2::boolean THEN $3 ELSE phone END,
         address    = CASE WHEN $4::boolean THEN $5 ELSE address END,
         updated_at = NOW()
       WHERE id = $6
       RETURNING id, name, email, phone, address, role, created_at`,
      [
        name ? String(name).trim() : null,
        phone !== undefined, phone ? String(phone).trim() : null,
        address !== undefined, address ? String(address).trim() : null,
        req.user.id,
      ],
    );
    res.json(toUser(rows[0]));
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const { rows } = await pool.query('SELECT password FROM users WHERE id = $1', [req.user.id]);
    const ok = await bcrypt.compare(currentPassword, rows[0].password);
    if (!ok) throw new HttpError(400, 'Your current password is incorrect.');
    if (currentPassword === newPassword) {
      throw new HttpError(400, 'Your new password must be different from the current one.');
    }
    const hash = await bcrypt.hash(newPassword, config.bcryptRounds);
    await pool.query('UPDATE users SET password = $1, updated_at = NOW() WHERE id = $2', [hash, req.user.id]);
    res.json({ message: 'Password updated successfully.' });
  } catch (error) {
    next(error);
  }
};

export const getUserOrders = async (req, res, next) => {
  try {
    res.json(await fetchOrders({ userId: req.user.id }));
  } catch (error) {
    next(error);
  }
};
