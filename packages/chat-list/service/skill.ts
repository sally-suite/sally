import { sessionDB, UserSkill } from './db';

export type { UserSkill };

// ── User Skill CRUD ─────────────────────────────────────────────

export const saveUserSkill = async (skill: UserSkill): Promise<void> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    const tx = db.transaction('user_skills', 'readwrite');
    const store = tx.objectStore('user_skills');
    await store.put(skill);
    await tx.done;
};

export const getUserSkill = async (name: string): Promise<UserSkill | undefined> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    return db.get('user_skills', name);
};

export const getAllUserSkills = async (): Promise<UserSkill[]> => {
    if (!sessionDB.isEnabled()) return [];
    const db = await sessionDB.getDb();
    return db.getAll('user_skills');
};

export const deleteUserSkill = async (name: string): Promise<void> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    const tx = db.transaction('user_skills', 'readwrite');
    await tx.objectStore('user_skills').delete(name);
    await tx.done;
};