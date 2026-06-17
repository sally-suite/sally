import { sync } from '../models/sync';

export async function initDatabase() {
  try {
    await sync(false);
    console.log('✅ Database synchronized');
  } catch (err) {
    console.error('❌ Database sync failed:', err);
    throw err;
  }
}
