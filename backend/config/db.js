import pg from 'pg';
import { config } from './env.js';

const { Pool, types } = pg;

// node-pg returns NUMERIC and BIGINT (COUNT) as strings. Convert them so the
// frontend receives real numbers (prices, counts, ratings).
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v))); // NUMERIC
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10))); // BIGINT

// SSL is needed by hosted databases (Neon, Render...). It is turned on when DB_SSL=true,
// or automatically when the connection string asks for it (?sslmode=require).
// The server's certificate is verified (Neon uses normal public certificates).
// Only if your host uses a self-signed certificate, set DB_SSL_INSECURE=true.
const databaseUrl = process.env.DATABASE_URL;
let connectionString = databaseUrl;
let sslFromUrl = false;
if (databaseUrl) {
  try {
    const url = new URL(databaseUrl);
    sslFromUrl = /require|verify/i.test(url.searchParams.get('sslmode') || '');
    // We set SSL ourselves below, so drop the options the driver would interpret differently
    ['sslmode', 'channel_binding', 'uselibpqcompat'].forEach((key) => url.searchParams.delete(key));
    connectionString = url.toString();
  } catch {
    /* not a parsable URL: pass it through unchanged and let the driver report the problem */
  }
}
const useSsl = process.env.DB_SSL === 'true' || sslFromUrl;
const ssl = useSsl ? { rejectUnauthorized: process.env.DB_SSL_INSECURE !== 'true' } : undefined;

// Hosted databases (Neon especially) close idle connections and "sleep" when unused,
// so keep idle connections short-lived and allow time for the database to wake up.
const poolSettings = {
  max: 10,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 20_000,
  keepAlive: true,
};

const pool = new Pool(
  databaseUrl
    ? { connectionString, ssl, ...poolSettings }
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_DATABASE,
        password: process.env.DB_PASSWORD,
        port: Number(process.env.DB_PORT) || 5432,
        ssl,
        ...poolSettings,
      },
);

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error:', err.message);
});

/** Called once at startup: confirms the DB is reachable and the schema exists. */
export async function checkDatabase() {
  try {
    const { rows } = await pool.query(
      `SELECT to_regclass('public.users') AS users, to_regclass('public.products') AS products`,
    );
    console.log('Connected to PostgreSQL');
    if (!rows[0].users || !rows[0].products) {
      console.warn(
        '\n  WARNING: database tables are missing.\n' +
          '  Run:  npm run db:init   (creates the tables)\n' +
          '        npm run db:seed   (adds sample products)\n',
      );
    }
  } catch (err) {
    console.error('\n  Could not connect to the database:', err.message);
    console.error('  Check DB_HOST / DB_PORT / DB_DATABASE / DB_USER / DB_PASSWORD in backend/.env\n');
  }
}

export { config };
export default pool;
