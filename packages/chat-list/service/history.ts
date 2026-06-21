import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { debounce } from 'chat-list/utils'
import { IChatMessage } from 'chat-list/types/message';
import { IChatTreeSnapshot } from 'chat-list/types/tree';
declare global {
    interface Window {
        indexedDB: IDBFactory;
    }
}

export interface Session {
    id: string;
    agent: string;
    model: string;
    input: string;
    messages: IChatMessage[];
    createdAt: string;
    memory: any[];
    images: any;
    tasks?: any[];
    projectId?: number;
    pinned?: boolean;
    tree?: IChatTreeSnapshot;
}

export interface UserSkill {
    name: string;
    displayName?: string;
    description: string;
    instruction: string;
    createdAt: string;
}

export interface UserMemory {
    name: string;
    content: string;
    createdAt: string;
}

interface ChatHistorySchema extends DBSchema {
    sessions: {
        key: string;
        value: Session;
        indexes: { 'createdAt': string };
    };
    user_skills: {
        key: string;
        value: UserSkill;
    };
    user_memories: {
        key: string;
        value: UserMemory;
    };
}

const DB_NAME = 'chat_history';
const STORE_NAME = 'sessions';
const SKILL_STORE_NAME = 'user_skills';
const MEMORY_STORE_NAME = 'user_memories';
const DB_VERSION = 3;

class SessionDB {
    private dbPromise: Promise<IDBPDatabase<ChatHistorySchema>>;
    private dbName: string;
    private enabled = true;
    constructor() {
        // this.dbPromise = this.initDB();
    }

    async initDB(docType: string): Promise<IDBPDatabase<ChatHistorySchema>> {
        this.dbName = `${DB_NAME}_${docType}`;
        if (typeof window === 'undefined' || !window.indexedDB) {
            this.enabled = false;
            return Promise.resolve(null);
        }

        this.dbPromise = openDB<ChatHistorySchema>(this.dbName, DB_VERSION, {
            upgrade(db, oldVersion, newVersion, transaction) {
                if (oldVersion < 1) {
                    const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                    store.createIndex('createdAt', 'createdAt', { unique: false });
                }
                if (oldVersion < 2) {
                    if (!db.objectStoreNames.contains(SKILL_STORE_NAME)) {
                        db.createObjectStore(SKILL_STORE_NAME, { keyPath: 'name' });
                    }
                }
                if (oldVersion < 3) {
                    if (!db.objectStoreNames.contains(MEMORY_STORE_NAME)) {
                        db.createObjectStore(MEMORY_STORE_NAME, { keyPath: 'name' });
                    }
                }
            }
        });
        return this.dbPromise;
    }

    async saveSession(session: Session): Promise<void> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);

        // Check if session exists before putting
        const existingSession = await store.get(session.id);
        if (existingSession) {
            if (existingSession.createdAt) {
                session.createdAt = existingSession.createdAt;
            }
            if (existingSession.pinned !== undefined) {
                session.pinned = existingSession.pinned;
            }
        }
        await store.put(session);
        await tx.done;

        console.log(`Session ${existingSession ? 'updated' : 'created'}: ${session.id}`);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('chat_history_changed', { detail: { id: session.id, existing: !!existingSession } }));
        }
    }

    async getSession(id: string): Promise<Session | undefined> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        return db.get(STORE_NAME, id);
    }

    async getAllSessions(): Promise<Session[]> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('createdAt' as never);

        const result: Session[] = [];
        let cursor = await index.openCursor(null, 'prev'); // 逆序遍历

        while (cursor) {
            result.push(cursor.value);
            cursor = await cursor.continue();
        }

        return result;
    }

    async deleteSession(id: string): Promise<void> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(STORE_NAME, 'readwrite');
        await tx.objectStore(STORE_NAME).delete(id);
        await tx.done;
    }

    async clearAllSessions(): Promise<void> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(STORE_NAME, 'readwrite');
        await tx.objectStore(STORE_NAME).clear();
        await tx.done;
    }
    async getSessionsPaginated(offset: number, limit: number, projectId?: number): Promise<Session[]> {
        if (!this.enabled) return [];
        const db = await this.dbPromise;
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('createdAt' as never);

        const allSessions: Session[] = [];
        let cursor = await index.openCursor(null, 'prev'); // 逆序遍历

        while (cursor) {
            const session = cursor.value;
            const isMatch = !projectId || session.projectId === projectId;
            if (isMatch) {
                allSessions.push(session);
            }
            cursor = await cursor.continue();
        }

        // Sort: pinned first, then createdAt descending
        allSessions.sort((a, b) => {
            const aPinned = !!a.pinned;
            const bPinned = !!b.pinned;
            if (aPinned && !bPinned) return -1;
            if (!aPinned && bPinned) return 1;
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });

        return allSessions.slice(offset, offset + limit);
    }
    async searchSessions(keyword: string, field: keyof Session, projectId?: number): Promise<Session[]> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const result: Session[] = [];

        let cursor = await store.openCursor();
        while (cursor) {
            const session = cursor.value;
            const value = session[field];
            const isProjectMatch = !projectId || session.projectId === projectId;

            // 仅对字符串字段执行模糊搜索
            if (isProjectMatch && typeof value === 'string' && value.includes(keyword)) {
                result.push(session);
            }
            cursor = await cursor.continue();
        }

        return result;
    }

    async saveUserSkill(skill: UserSkill): Promise<void> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(SKILL_STORE_NAME, 'readwrite');
        const store = tx.objectStore(SKILL_STORE_NAME);
        await store.put(skill);
        await tx.done;
    }

    async getUserSkill(name: string): Promise<UserSkill | undefined> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        return db.get(SKILL_STORE_NAME, name);
    }

    async getAllUserSkills(): Promise<UserSkill[]> {
        if (!this.enabled) return [];
        const db = await this.dbPromise;
        return db.getAll(SKILL_STORE_NAME);
    }

    async deleteUserSkill(name: string): Promise<void> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(SKILL_STORE_NAME, 'readwrite');
        await tx.objectStore(SKILL_STORE_NAME).delete(name);
        await tx.done;
    }

    async saveUserMemory(memory: UserMemory): Promise<void> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(MEMORY_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MEMORY_STORE_NAME);
        await store.put(memory);
        await tx.done;
    }

    async getUserMemory(name: string): Promise<UserMemory | undefined> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        return db.get(MEMORY_STORE_NAME, name);
    }

    async getAllUserMemories(): Promise<UserMemory[]> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        return db.getAll(MEMORY_STORE_NAME);
    }

    async deleteUserMemory(name: string): Promise<void> {
        if (!this.enabled) return;
        const db = await this.dbPromise;
        const tx = db.transaction(MEMORY_STORE_NAME, 'readwrite');
        await tx.objectStore(MEMORY_STORE_NAME).delete(name);
        await tx.done;
    }
}

// Export singleton instance
export const sessionDB = new SessionDB();
export const initDB = (docType: string) => sessionDB.initDB(docType);
// Export convenience methods
export const saveSession = debounce((session: Session) => sessionDB.saveSession(session), 500);
export const getSession = (id: string) => sessionDB.getSession(id);
export const getAllSessions = () => sessionDB.getAllSessions();
export const deleteSession = (id: string) => sessionDB.deleteSession(id);
export const clearAllSessions = () => sessionDB.clearAllSessions();
export const getSessionsPaginated = (offset: number, limit: number, projectId?: number) => sessionDB.getSessionsPaginated(offset, limit, projectId);
export const searchSessions = (keyword: string, field: keyof Session, projectId?: number) => sessionDB.searchSessions(keyword, field, projectId);

export const saveUserSkill = (skill: UserSkill) => sessionDB.saveUserSkill(skill);
export const getUserSkill = (name: string) => sessionDB.getUserSkill(name);
export const getAllUserSkills = () => sessionDB.getAllUserSkills();
export const deleteUserSkill = (name: string) => sessionDB.deleteUserSkill(name);

export const saveUserMemory = (memory: UserMemory) => sessionDB.saveUserMemory(memory);
export const getUserMemory = (name: string) => sessionDB.getUserMemory(name);
export const getAllUserMemories = () => sessionDB.getAllUserMemories();
export const deleteUserMemory = (name: string) => sessionDB.deleteUserMemory(name);
