/**
 * One-time migration: split legacy `sessions` JSON blobs into the new
 * split-table layout.
 *
 *   messages → session_messages
 *   memory   → session_memory
 *   tree     → session_trees
 *
 * (Images are intentionally NOT migrated — the enterprise edition follows the
 * desk flow where images live in the project folder, not the session record.)
 *
 * The legacy JSON columns on `sessions` are kept untouched as a backup, so this
 * is safe to re-run / roll back. Run with:
 *
 *   node -r dotenv/config --import tsx src/scripts/migrate-sessions.ts
 */
import sequelize from '../models/db';
import Session from '../models/sessions';
import SessionMessage from '../models/session_messages';
import SessionMemory from '../models/session_memory';
import SessionTree from '../models/session_trees';

const safeJson = (v: any): any => {
  if (!v) return v;
  try {
    return typeof v === 'string' ? JSON.parse(v) : v;
  } catch {
    return v;
  }
};

async function migrate() {
  await sequelize.authenticate();
  const sessions = await Session.findAll();
  console.log(`Migrating ${sessions.length} sessions...`);

  let migrated = 0;
  for (const s of sessions) {
    const data = s.toJSON();
    const id = data.id as string;
    const email = data.email as string;

    // messages
    const messages = safeJson(data.messages) || [];
    if (messages.length) {
      await SessionMessage.destroy({ where: { sessionId: id } });
      await SessionMessage.bulkCreate(
        messages
          .filter((m: any) => m && m.type !== 'card')
          .map((m: any, idx: number) => ({
            sessionId: id, seq: idx, role: m.role || null, type: m.type || null,
            content: m, sender: m.from ?? null, mentions: m.mentions ?? null,
            context: typeof m.context === 'string' ? m.context : null,
            contextItems: m.contextItems ?? null, tool: m.tool ?? null,
            position: m.position ?? null, isDeleted: false,
          }))
      );
    }

    // memory
    const memory = safeJson(data.memory) || [];
    if (memory.length) {
      await SessionMemory.destroy({ where: { sessionId: id } });
      await SessionMemory.bulkCreate(
        memory.map((m: any, idx: number) => ({
          sessionId: id, memoryKey: m.key != null ? String(m.key) : `idx_${idx}`,
          value: m, seq: idx,
        }))
      );
    }

    // tree
    const tree = safeJson(data.tree) || null;
    if (tree) {
      await SessionTree.destroy({ where: { sessionId: id } });
      await SessionTree.create({ sessionId: id, tree });
    }

    migrated++;
    if (migrated % 20 === 0) console.log(`  ... ${migrated}/${sessions.length}`);
  }

  console.log(`Done. Migrated ${migrated} sessions. Legacy JSON columns preserved as backup.`);
  await sequelize.close();
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
