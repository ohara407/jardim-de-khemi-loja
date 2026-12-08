import { endDatabasePool, initializeDatabase } from '../src/db/postgres.ts';

try {
  await initializeDatabase();
  console.log('Migrações PostgreSQL aplicadas.');
} finally {
  await endDatabasePool();
}
