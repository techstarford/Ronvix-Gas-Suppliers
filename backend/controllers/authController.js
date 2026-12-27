import bcrypt from 'bcrypt';
import pool from '../config/db.js';
import { config } from '../config/env.js';
import { signToken } from '../middleware/auth.js';
import { toUser } from '../utils/serializers.js';
import { HttpError } from '../utils/http.js';

const normalizeEmail = (email) => String(email).trim().toLowerCase();

// Used so a login for an unknown email takes about as long as a real one
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const sessionPayload = (user) => ({ token: signToken(user), user: toUser(user) });

export const register = async (req, res, next) => {
  try {
    const name = String(req.body.name).trim();
    const email = normalizeEmail(req.body.email);
    const hash = await bcrypt.hash(req.body.password, config.bcryptRounds);

    // role is ALWAYS 'user' here: nobody can make themselves an admin by signing up
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, 'user')
       RETURNING id, name, email, phone, address, role, created_at`,
      [name, email, hash],
    );
    res.status(201).json(sessionPayload(rows[0]));
  } catch (error) {
    if (error.code === '23505') {
      return next(new HttpError(409, 'An account with this email already exists. Try logging in.'));
    }
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { rows } = await pool.query(
      `SELECT id, name, email, phone, address, role, password, created_at
         FROM users WHERE LOWER(email) = $1`,
      [email],
    );
    const user = rows[0];
    const ok = await bcrypt.compare(req.body.password, user ? user.password : DUMMY_HASH);
    if (!user || !ok) {
      throw new HttpError(401, 'Incorrect email or password.');
    }
    res.json(sessionPayload(user));
  } catch (error) {
    next(error);
  }
};

/** Lets the browser re-check its session and get the CURRENT role. */
export const me = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email, phone, address, role, created_at FROM users WHERE id = $1',
      [req.user.id],
    );
    res.json({ user: toUser(rows[0]) });
  } catch (error) {
    next(error);
  }
};
