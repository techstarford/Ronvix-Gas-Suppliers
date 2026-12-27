import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config, assertConfig } from './config/env.js';

assertConfig(); // stops with a clear message if JWT_SECRET / DB settings are missing

const { checkDatabase, default: pool } = await import('./config/db.js');
const { notFound, errorHandler } = await import('./middleware/errorHandler.js');
const { default: authRoutes } = await import('./routes/auth.js');
const { default: productRoutes } = await import('./routes/products.js');
const { default: cartRoutes } = await import('./routes/cart.js');
const { default: wishlistRoutes } = await import('./routes/wishlist.js');
const { default: orderRoutes } = await import('./routes/orders.js');
const { default: userRoutes } = await import('./routes/users.js');
const { default: adminRoutes } = await import('./routes/admin.js');
const { default: newsletterRoutes } = await import('./routes/newsletter.js');

const app = express();
app.disable('x-powered-by');
// Needed on hosts behind a proxy (Render, Railway, Nginx...) so rate limiting sees real IPs
if (config.isProduction) app.set('trust proxy', 1);

// CSP is off because the pages use inline handlers and CDN fonts/icons.
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));

/* CORS: same-origin always works. For a separate frontend list it in CORS_ORIGIN.
   In development any localhost / 127.0.0.1 port is allowed (Live Server etc.). */
const devOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
app.use(
  cors((req, callback) => {
    const origin = req.get('origin');
    // No Origin header (curl, server-to-server) or the page was served by this very server
    const sameOrigin = origin && origin === `${req.protocol}://${req.get('host')}`;
    const allowed =
      !origin ||
      sameOrigin ||
      config.corsOrigins.includes(origin) ||
      (!config.isProduction && devOrigin.test(origin));
    if (allowed) return callback(null, { origin: true });
    callback(new Error('Not allowed by CORS'));
  }),
);

app.use(express.json({ limit: '100kb' }));

/* Brute-force protection: only FAILED login/signup attempts count */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

/* Health check: always 200 (so the host keeps the service up) but says whether the database answers */
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.json({ status: 'ok', database: 'unreachable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api', notFound);

/* Serve the website from the same server: http://localhost:5000 */
if (config.serveFrontend) {
  app.use(express.static(config.frontendDir, { extensions: ['html'], index: 'index.html' }));
}

app.use(errorHandler);

app.listen(config.port, async () => {
  console.log(`RonVick Gas server running on http://localhost:${config.port}`);
  if (config.serveFrontend) console.log(`Website:  http://localhost:${config.port}/`);
  console.log(`API:      http://localhost:${config.port}/api`);
  await checkDatabase();
});
