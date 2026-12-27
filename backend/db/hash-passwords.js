// Converts plain-text passwords in the users table into bcrypt hashes,
// keeping each person's CURRENT password (so they log in with what they already use).
// Rows that are already bcrypt hashes are left untouched.
//
//   npm run passwords:hash
import bcrypt from 'bcrypt';
import pool, { config } from '../config/db.js';

try {
  const { rows } = await pool.query('SELECT id, email, password FROM users');
  let converted = 0;
  const kept = [];

  for (const user of rows) {
    if (typeof user.password === 'string' && /^\$2[aby]\$/.test(user.password)) {
      kept.push(user.email);
      continue;
    }
    if (!user.password) {
      console.log(`Skipped ${user.email}: no password stored.`);
      continue;
    }
    const hash = await bcrypt.hash(user.password, config.bcryptRounds ?? 12);
    await pool.query('UPDATE users SET password = $1 WHERE id = $2', [hash, user.id]);
    console.log(`Hashed the password of ${user.email} (same password, now secure).`);
    converted++;
  }

  console.log(`\nDone. ${converted} converted, ${kept.length} were already hashed.`);
  if (kept.length) console.log('Already hashed (unchanged):', kept.join(', '));
} catch (error) {
  console.error('Failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
