import { hashPassword } from '../src/auth/password.ts';
import { endDatabasePool, initializeDatabase, pool } from '../src/db/postgres.ts';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
const password = process.env.ADMIN_PASSWORD ?? '';

if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  throw new Error('ADMIN_EMAIL deve conter um endereço de e-mail válido.');
}
if (password.length < 12 || password.length > 128) {
  throw new Error('ADMIN_PASSWORD deve ter entre 12 e 128 caracteres.');
}

try {
  await initializeDatabase();
  const hash = await hashPassword(password);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [2_026_120_8]);
    const existing = await client.query(
      "SELECT 1 FROM admin_settings WHERE key IN ('admin_email','admin_password_hash')"
    );
    if (existing.rowCount > 0) {
      throw new Error('Usuário administrador já provisionado; o script não sobrescreve contas.');
    }
    await client.query(
      `INSERT INTO admin_settings(key,value) VALUES
        ('admin_email',$1),('admin_password_hash',$2)`,
      [email, hash]
    );
    await client.query('COMMIT');
    console.log('Usuário administrador inicial criado.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} finally {
  await endDatabasePool();
}
