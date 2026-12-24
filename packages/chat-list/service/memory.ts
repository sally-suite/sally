import { sessionDB, UserMemory } from './db';

export type { UserMemory };

// ── User Memory CRUD ────────────────────────────────────────────

export const saveUserMemory = async (memory: UserMemory): Promise<void> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    if (!db) return;
    const tx = db.transaction('user_memories', 'readwrite');
    const store = tx.objectStore('user_memories');
    await store.put(memory);
    await tx.done;
};

export const getUserMemory = async (name: string): Promise<UserMemory | undefined> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    if (!db) return;
    return db.get('user_memories', name);
};

export const getAllUserMemories = async (): Promise<UserMemory[]> => {
    if (!sessionDB.isEnabled()) return [];
    const db = await sessionDB.getDb();
    if (!db) return [];
    return db.getAll('user_memories');
};

export const deleteUserMemory = async (name: string): Promise<void> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    if (!db) return;
    const tx = db.transaction('user_memories', 'readwrite');
    await tx.objectStore('user_memories').delete(name);
    await tx.done;
};