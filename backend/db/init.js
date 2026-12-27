// Creates / updates all tables. Usage:  npm run db:init
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

try {
  await pool.query(sql);
  console.log('Database tables are ready.');
} catch (err) {
  console.error('Failed to initialise the database:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
