import sequelize from '../models/db';
// Importing models/sync registers all model definitions as a side effect,
// and gives us the sync() helper (which also cleans stale _backup tables).
import { sync } from '../models/sync';
import { seedAdminUsers } from '../service/local-auth';

/**
 * Standalone database migration entry point.
 *
 * Responsibilities (moved OUT of the app startup path so that multiple
 * app instances / PM2 cluster workers can start concurrently without
 * racing on DDL):
 *   1. Verify DB connectivity.
 *   2. Acquire a PostgreSQL session-level advisory lock so that even if
 *      several instances run this script concurrently (e.g. docker
 *      compose --scale app=3), only one actually performs the migration.
 *   3. Clean stale `_backup` tables, run sequelize.sync({ alter: true })
 *      and seed missing admin accounts.
 *   4. Release the lock and exit. Failures exit non-zero so deployment
 *      tooling (container entrypoint / CI) can abort before starting
 *      an app instance against a wrong schema.
 *
 * Usage (production bundle):  node dist/migrate.js
 * Usage (development):        npm run migrate
 */

// Arbitrary but fixed cluster-wide lock key for this application.
const MIGRATION_LOCK_KEY = 8620013001;

const LOCK_WAIT_MS = parseInt(process.env.MIGRATE_LOCK_WAIT_MS || '60000', 10);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run a raw query on a dedicated pg connection (avoids Sequelize pool routing). */
function rawQuery(connection: any, sql: string): Promise<any> {
  return new Promise((resolve, reject) => {
    connection.query(sql, (err: Error | null, result: any) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

/** Acquire a dedicated pooled connection for the advisory lock. */
async function getLockConnection(): Promise<any> {
  const connectionManager = sequelize.connectionManager as any;
  return connectionManager.getConnection();
}

async function acquireMigrationLock(connection: any): Promise<void> {
  const deadline = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    const result = await rawQuery(
      connection,
      `SELECT pg_try_advisory_lock(${MIGRATION_LOCK_KEY}) AS locked`
    );
    if (result?.rows?.[0]?.locked) {
      console.log('🔐 Migration lock acquired');
      return;
    }

    if (Date.now() > deadline) {
      throw new Error(
        `Timed out after ${LOCK_WAIT_MS}ms waiting for the migration lock (another instance is migrating?)`
      );
    }

    console.log('⏳ Migration lock busy, retrying in 1s...');
    await sleep(1000);
  }
}

async function releaseMigrationLock(connection: any): Promise<void> {
  try {
    // Unlock on the SAME session that holds the lock.
    await rawQuery(connection, `SELECT pg_advisory_unlock(${MIGRATION_LOCK_KEY})`);
    const connectionManager = sequelize.connectionManager as any;
    await connectionManager.releaseConnection(connection);
    console.log('🔓 Migration lock released');
  } catch (err) {
    // Session locks are released automatically when the connection closes.
    console.warn('⚠️ Failed to release migration lock explicitly:', err);
  }
}

async function main() {
  console.log('🚚 Starting database migration...');

  // 1. Connectivity check
  await sequelize.authenticate();
  console.log('✅ Database connection verified');

  // 2. Cross-instance mutual exclusion (dedicated connection held throughout)
  const lockConnection = await getLockConnection();

  try {
    await acquireMigrationLock(lockConnection);

    // 3. Schema sync (includes stale `_backup` table cleanup inside sync()).
    await sync(false);
    console.log('✅ Database synchronized');

    // 4. Seed admin accounts (only creates MISSING admins — never resets
    //    passwords of existing accounts unless FORCE_RESET_ADMIN_PASSWORD=true).
    await seedAdminUsers();
  } finally {
    await releaseMigrationLock(lockConnection);
  }

  await sequelize.close();
  console.log('🏁 Migration complete');
}

main().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
