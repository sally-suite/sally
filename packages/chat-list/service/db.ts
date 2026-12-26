import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { IChatMessage } from 'chat-list/types/message';
import { IChatTreeSnapshot } from 'chat-list/types/tree';

// ── Interfaces ─────────────────────────────────────────────────────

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
    docType?: string;
    docId?: string;
    docName?: string;
    pinned?: boolean;
    tree?: IChatTreeSnapshot;
    /** Sub-agent delegation (server list payload only): child-session count for the tree UI. */
    subCount?: number;
}

/** One delegated sub-agent run of a parent session (GET /history/sub_runs row). */
export interface SubRunInfo {
    childSessionId: string;
    parentRunId: string;
    agent: string;
    task: string;
    status: 'running' | 'completed' | 'partial' | 'error' | 'cancelled';
    summary?: string;
    startedAt?: string;
    endedAt?: string;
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
    /** Human-readable title (e.g. "User preference — Tailwind CSS"); defaults to content summary */
    title?: string;
    content: string;
    /** Optional tags such as preference / project / workflow / fact */
    tags?: string[];
    createdAt: string;
}

// ── IndexedDB schema ───────────────────────────────────────────────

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

declare global {
    interface Window {
        indexedDB: IDBFactory;
    }
}

// ── SessionDB class ─────────────────────────────────────────────────

class SessionDB {
    private dbPromise!: Promise<IDBPDatabase<ChatHistorySchema>>;
    private dbName!: string;
    private enabled = true;

    constructor() {
        // no-op: initDB must be called explicitly
    }

    async initDB(docType: string): Promise<IDBPDatabase<ChatHistorySchema>> {
        this.dbName = `${DB_NAME}_${docType}`;
        if (typeof window === 'undefined' || !window.indexedDB) {
            this.enabled = false;
            return Promise.resolve(null as unknown as IDBPDatabase<ChatHistorySchema>);
        }

        this.dbPromise = openDB<ChatHistorySchema>(this.dbName, DB_VERSION, {
            upgrade(db, oldVersion) {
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
            },
        });
        return this.dbPromise;
    }

    getStoreNames() {
        return { STORE_NAME, SKILL_STORE_NAME, MEMORY_STORE_NAME };
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    async getDb() {
        return this.dbPromise;
    }
}

export const sessionDB = new SessionDB();
export const initDB = (docType: string) => sessionDB.initDB(docType);