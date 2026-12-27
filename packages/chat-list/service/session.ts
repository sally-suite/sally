import { sessionDB, Session, SubRunInfo, initDB } from './db';
import { debounce } from 'chat-list/utils';

export type { Session, SubRunInfo };
export { initDB };

// ── Session CRUD ─────────────────────────────────────────────────

const saveSessionToDB = async (session: Session): Promise<void> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    const tx = db.transaction('sessions', 'readwrite');
    const store = tx.objectStore('sessions');

    // Check if session exists before putting
    const existingSession = await store.get(session.id);
    if (existingSession) {
        if (existingSession.createdAt) {
            session.createdAt = existingSession.createdAt;
        }
        // Preserve the stored pin only when the caller doesn't specify one
        // (e.g. chat-flow autosaves); explicit true/false (pin toggle) wins.
        if (session.pinned === undefined && existingSession.pinned !== undefined) {
            session.pinned = existingSession.pinned;
        }
    }
    await store.put(session);
    await tx.done;

    console.log(`Session ${existingSession ? 'updated' : 'created'}: ${session.id}`);
    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent('chat_history_changed', {
                detail: { id: session.id, existing: !!existingSession },
            })
        );
    }
};

export const saveSession = debounce(saveSessionToDB, 500);

export const getSession = async (id: string): Promise<Session | undefined> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    return db.get('sessions', id);
};

export const getAllSessions = async (): Promise<Session[]> => {
    if (!sessionDB.isEnabled()) return [];
    const db = await sessionDB.getDb();
    const tx = db.transaction('sessions', 'readonly');
    const store = tx.objectStore('sessions');
    const index = store.index('createdAt');

    const result: Session[] = [];
    let cursor = await index.openCursor(null, 'prev');
    while (cursor) {
        result.push(cursor.value);
        cursor = await cursor.continue();
    }
    return result;
};

// Sub-agent delegation: local (CDN) builds never start server-side delegate runs, so
// there are no child sessions to list.
export const getSubRuns = async (_parentSessionId: string): Promise<SubRunInfo[]> => [];

export const deleteSession = async (id: string): Promise<void> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    const tx = db.transaction('sessions', 'readwrite');
    await tx.objectStore('sessions').delete(id);
    await tx.done;
};

export const clearAllSessions = async (): Promise<void> => {
    if (!sessionDB.isEnabled()) return;
    const db = await sessionDB.getDb();
    const tx = db.transaction('sessions', 'readwrite');
    await tx.objectStore('sessions').clear();
    await tx.done;
};

export const getSessionsPaginated = async (
    offset: number,
    limit: number,
    projectId?: number
): Promise<Session[]> => {
    if (!sessionDB.isEnabled()) return [];    const db = await sessionDB.getDb();
    const tx = db.transaction('sessions', 'readonly');
    const store = tx.objectStore('sessions');
    const index = store.index('createdAt');

    const allSessions: Session[] = [];
    let cursor = await index.openCursor(null, 'prev');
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
};

export const searchSessions = async (
    keyword: string,
    field: keyof Session,
    projectId?: number
): Promise<Session[]> => {
    if (!sessionDB.isEnabled()) return [];
    const db = await sessionDB.getDb();
    const tx = db.transaction('sessions', 'readonly');
    const store = tx.objectStore('sessions');
    const result: Session[] = [];

    let cursor = await store.openCursor();
    while (cursor) {
        const session = cursor.value;
        const value = session[field];
        const isProjectMatch = !projectId || session.projectId === projectId;

        if (isProjectMatch && typeof value === 'string' && value.includes(keyword)) {
            result.push(session);
        }
        cursor = await cursor.continue();
    }

    return result;
};