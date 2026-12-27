import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import { config } from '../config/env.js';

/** Requires a valid Bearer token. Loads the CURRENT user (and role) from the database. */
export const verifyToken = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Please log in to continue.', code: 'NO_TOKEN' });
    }

    const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const { rows } = await pool.query(
      'SELECT id, name, email, role FROM users WHERE id = $1',
      [decoded.id],
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Account no longer exists. Please log in again.', code: 'NO_USER' });
    }

    req.user = rows[0];
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Your session expired. Please log in again.', code: 'TOKEN_EXPIRED' });
    }
    if (error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
      return res.status(401).json({ error: 'Invalid session. Please log in again.', code: 'BAD_TOKEN' });
    }
    next(error);
  }
};

/** Use AFTER verifyToken. */
export const isAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Admins only.', code: 'NOT_ADMIN' });
  }
  next();
};

export const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });

export default verifyToken;
