import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Always load backend/.env, no matter which folder the server is started from
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  isProduction,
  port: Number(process.env.PORT) || 5000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 12,
  // Comma separated list, e.g. https://ronvickgas.com,https://www.ronvickgas.com
  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  // Serve the ../frontend folder from this same server (recommended)
  serveFrontend: process.env.SERVE_FRONTEND !== 'false',
  frontendDir: path.join(__dirname, '..', '..', 'frontend'),
};

/** Stop early, with a clear message, if something required is missing. */
export function assertConfig() {
  const problems = [];
  if (!config.jwtSecret || config.jwtSecret.length < 16) {
    problems.push(
      'JWT_SECRET is missing or too short (min 16 characters). Login and signup cannot work without it.\n' +
        '   Generate one with:\n' +
        '   node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"\n' +
        '   then add  JWT_SECRET=<that value>  to backend/.env',
    );
  }
  const hasDb = process.env.DATABASE_URL || (process.env.DB_HOST && process.env.DB_DATABASE);
  if (!hasDb) {
    problems.push('Database settings are missing. Set DB_HOST, DB_PORT, DB_DATABASE, DB_USER, DB_PASSWORD (or DATABASE_URL) in backend/.env');
  }
  if (problems.length) {
    console.error('\n  Cannot start the server:\n');
    problems.forEach((p) => console.error('  - ' + p + '\n'));
    process.exit(1);
  }
}
