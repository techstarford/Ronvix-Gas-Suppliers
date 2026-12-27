// Creates an admin account, or promotes an existing user to admin.
//
//   npm run admin:create -- --email you@example.com --name "Your Name" --password "StrongPass123"
//   npm run admin:create -- --email existing@user.com          (promote an existing account)
import bcrypt from 'bcrypt';
import pool, { config } from '../config/db.js';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
}
const email = (args.email || '').trim().toLowerCase();
const name = (args.name || '').trim();
const password = args.password || '';

if (!email) {
  console.error('Usage: npm run admin:create -- --email <email> [--name "<name>"] [--password "<min 8 chars>"]');
  process.exit(1);
}

try {
  const existing = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
  if (existing.rows.length) {
    if (password) {
      if (password.length < 8) throw new Error('Password must be at least 8 characters');
      const hash = await bcrypt.hash(password, config.bcryptRounds ?? 12);
      await pool.query(`UPDATE users SET role='admin', password=$2, updated_at=NOW() WHERE id=$1`, [existing.rows[0].id, hash]);
    } else {
      await pool.query(`UPDATE users SET role='admin', updated_at=NOW() WHERE id=$1`, [existing.rows[0].id]);
    }
    console.log(`${email} is now an admin.`);
  } else {
    if (!name || password.length < 8) {
      throw new Error('To create a new admin, provide --name and a --password of at least 8 characters.');
    }
    const hash = await bcrypt.hash(password, 12);
    await pool.query(`INSERT INTO users (name, email, password, role) VALUES ($1,$2,$3,'admin')`, [name, email, hash]);
    console.log(`Admin account created for ${email}.`);
  }
} catch (err) {
  console.error('Failed:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
