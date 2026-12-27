import pool from '../config/db.js';

export const subscribe = async (req, res, next) => {
  try {
    const email = String(req.body.email).trim().toLowerCase();
    await pool.query(
      `INSERT INTO newsletter_subscribers (email) VALUES ($1)
       ON CONFLICT DO NOTHING`,
      [email],
    );
    // Same answer whether or not they were already subscribed
    res.status(201).json({ message: 'Thank you for subscribing!' });
  } catch (error) {
    next(error);
  }
};
