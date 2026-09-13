import sequelize from '../models/db';

/**
 * Verify database connectivity at app startup.
 *
 * NOTE: schema synchronization (sequelize.sync) and seeding have been moved
 * OUT of the app startup path into `scripts/migrate.ts` so that multiple app
 * instances can start concurrently without racing on DDL. Run the migration
 * once per deployment BEFORE starting the app instances
 * (`npm run migrate` / container entrypoint).
 */
export async function initDatabase() {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connection verified');
  } catch (err) {
    console.error('❌ Database connection failed:', err);
    throw err;
  }
}
