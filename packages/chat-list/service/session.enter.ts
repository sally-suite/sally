import api from '@api/index';
import { Session } from './db';

export type { Session };

/**
 * Enterprise edition session service.
 *
 * Exposes the SAME public API as `session.ts` / `session.desk.ts` so the shared
 * callers (chatContext, session-list, nav-left, tools) work unchanged. But all
 * writes go through the enterprise server's split-table endpoints
 * (`/history/sync_session`, `/history/upsert_messages`, ...) so messages,
 * memory, tree and attachments are persisted to dedicated tables / object
 * storage instead of one giant JSON blob. Online & desktop builds never resolve
 * this file (they resolve `session.ts` / `session.desk.ts`).
 */

// ── Session CRUD ────────────────────────────────────────────────

let currentDocType = '';

export const initDB = async (docType: string): Promise<void> => {
    // No-op: backed by server API. Enterprise sessions are partitioned by
    // document type (doc / sheet / slide / ...) in the server's sessions table,
    // so record the docType and attach it to every read / write below.
    currentDocType = docType || '';
};

// ── Incremental sync internals ──────────────────────────────────
//
// `saveSession` used to ship the WHOLE session (all messages of all tree
// branches + memory + tree + images) to `/sync_session` on every turn, and the
// server destroyed + rebuilt the split tables each time — O(N²) writes over a
// session's lifetime, plus wasted base64 image payloads the server discarded.
//
// Now:
//  1. metadata (sessions table only) — small payload, every save
//  2. messages  — only NEW messages (diff by client `_id`) → `/upsert_messages`
//     (idempotent: server dedups on unique (session_id, msg_id))
//  3. memory    — only when its content hash changed → `/upsert_memory`
//  4. tree      — only when its content hash changed → `/save_tree`
// `/sync_session` (full rebuild) is kept as bootstrap / fallback.

interface SyncSnapshot {
    msgIds: Set<string>;
    memoryHash: string;
    treeHash: string;
}

const lastSyncMap = new Map<string, SyncSnapshot>();
const retryTimers = new Map<string, any>();

const stableStringify = (v: any): string => {
    try {
        return JSON.stringify(v);
    } catch {
        return String(Date.now());
    }
};

const msgKey = (m: any): string => (m?._id != null ? String(m._id) : `__anon_${stableStringify(m)}`);

const snapshotOf = (messages: any[], memory: any[], tree: any): SyncSnapshot => ({
    msgIds: new Set(messages.map(msgKey)),
    memoryHash: stableStringify(memory || []),
    treeHash: stableStringify(tree ?? null),
});

const sameSnapshot = (a: SyncSnapshot, b: SyncSnapshot): boolean => {
    if (a.memoryHash !== b.memoryHash || a.treeHash !== b.treeHash) return false;
    if (a.msgIds.size !== b.msgIds.size) return false;
    for (const id of a.msgIds) {
        if (!b.msgIds.has(id)) return false;
    }
    return true;
};

const dispatchHistoryChanged = (session: Session) => {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent('chat_history_changed', {
                detail: { id: session.id, existing: true },
            })
        );
    }
};

const fullSync = async (session: Session): Promise<void> => {
    // Server discards images — never upload base64 payloads for nothing.
    await api.syncSession({
        ...session,
        images: null,
        docType: (session as any).docType || currentDocType,
    });
    const messages = (session.messages || []).filter((m: any) => m && m.type !== 'card');
    lastSyncMap.set(String(session.id), snapshotOf(messages, session.memory || [], (session as any).tree));
};

const RETRY_DELAYS = [3000, 10000, 30000];

const scheduleRetry = (session: Session, attempt: number) => {
    if (attempt >= RETRY_DELAYS.length) {
        console.error('saveSession: giving up after retries for', session.id);
        return;
    }
    if (retryTimers.has(String(session.id))) return; // a newer save already queued
    const timer = setTimeout(async () => {
        retryTimers.delete(String(session.id));
        try {
            // One full rebuild resyncs everything; cheap relative to losing data.
            await fullSync(session);
            dispatchHistoryChanged(session);
        } catch (e) {
            console.error('saveSession: retry failed', e);
            scheduleRetry(session, attempt + 1);
        }
    }, RETRY_DELAYS[attempt]);
    retryTimers.set(String(session.id), timer);
};

const doSave = async (session: Session): Promise<void> => {
    const id = String(session.id);
    const messages = (session.messages || []).filter((m: any) => m && m.type !== 'card');
    const prev = lastSyncMap.get(id);
    try {
        // 1. Metadata only (sessions table, tiny payload). Empty legacy JSON
        //    columns keep the row small — real data lives in the split tables.
        await api.saveSession({
            id: session.id,
            agent: session.agent,
            model: session.model,
            input: session.input,
            messages: [],
            memory: [],
            images: null,
            tasks: session.tasks || [],
            projectId: (session as any).projectId,
            docType: (session as any).docType || currentDocType,
            docId: (session as any).docId,
            docName: (session as any).docName,
            tree: null,
        });

        if (!prev) {
            // First save in this app run: bootstrap via full split sync so the
            // server-side split tables are guaranteed to match the client.
            await fullSync(session);
        } else {
            const next = snapshotOf(messages, session.memory || [], (session as any).tree);
            if (!sameSnapshot(prev, next)) {
                // 2. New messages only
                const newMessages = messages.filter((m: any) => !prev.msgIds.has(msgKey(m)));
                if (newMessages.length) {
                    await api.upsertMessages({ sessionId: session.id, messages: newMessages });
                }
                // 3. Memory (replace-style, but only when it actually changed)
                if (next.memoryHash !== prev.memoryHash) {
                    await api.upsertMemory({ sessionId: session.id, memory: session.memory || [] });
                }
                // 4. Tree (only when it actually changed)
                if ((session as any).tree && next.treeHash !== prev.treeHash) {
                    await api.saveTree({ sessionId: session.id, tree: (session as any).tree });
                }
                lastSyncMap.set(id, next);
            }
        }
        dispatchHistoryChanged(session);
    } catch (e) {
        console.error('saveSession(incremental): failed, falling back to full sync', e);
        try {
            await fullSync(session);
            dispatchHistoryChanged(session);
        } catch (e2) {
            console.error('saveSession(full sync): failed, queued for retry', e2);
            scheduleRetry(session, 0);
        }
    }
};

// ── Debounce with flush, keyed per session ──────────────────────
// A single global debounce could swallow another conversation's save when the
// user switches sessions quickly, and the shared util has no flush(), so the
// last save could be lost on tab close. Manage our own timers instead.

const pendingSaves = new Map<string, { session: Session; timer: any }>();

export const saveSession = (session: Session): void => {
    if (!session || !session.id) return;
    const key = String(session.id);
    const existing = pendingSaves.get(key);
    if (existing) {
        clearTimeout(existing.timer);
    }
    const timer = setTimeout(() => {
        pendingSaves.delete(key);
        doSave(session);
    }, 500);
    pendingSaves.set(key, { session, timer });
};

const flushPendingSaves = () => {
    for (const [, entry] of Array.from(pendingSaves.entries())) {
        clearTimeout(entry.timer);
        // fire-and-forget: page may be going away
        doSave(entry.session).catch((e) => console.error('flushPendingSaves:', e));
    }
    pendingSaves.clear();
};

if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', flushPendingSaves);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            flushPendingSaves();
        }
    });
}

export const getSession = async (id: string): Promise<Session | undefined> => {
    try {
        return await api.getSession({ id });
    } catch (e) {
        console.error('getSession: failed', e);
    }
    return undefined;
};

export const getAllSessions = async (): Promise<Session[]> => {
    try {
        return await api.getAllSessions({ docType: currentDocType }) || [];
    } catch (e) {
        console.error('getAllSessions: failed', e);
    }
    return [];
};

export const deleteSession = async (id: string): Promise<void> => {
    try {
        await api.deleteSession({ id });
    } catch (e) {
        console.error('deleteSession: failed', e);
    }
};

export const clearAllSessions = async (): Promise<void> => {
    try {
        await api.clearSessions();
    } catch (e) {
        console.error('clearAllSessions: failed', e);
    }
};

export const getSessionsPaginated = async (
    offset: number,
    limit: number,
    projectId?: number
): Promise<Session[]> => {
    try {
        return await api.getSessions({ offset, limit, projectId, docType: currentDocType }) || [];
    } catch (e) {
        console.error('getSessionsPaginated: failed', e);
    }
    return [];
};

export const searchSessions = async (
    keyword: string,
    field: keyof Session,
    projectId?: number
): Promise<Session[]> => {
    try {
        return await api.searchSessions({ keyword, field, projectId, docType: currentDocType }) || [];
    } catch (e) {
        console.error('searchSessions: failed', e);
    }
    return [];
};

// ── Enterprise granular helpers (optional, for incremental sync later) ──
// These are NOT required by the shared callers today — `saveSession` already
// splits via `/sync_session`. They exist so the enterprise frontend can adopt
// true incremental, per-message sync without changing public signatures.

export const upsertMessages = async (
    sessionId: string,
    messages: Session['messages']
): Promise<void> => {
    try {
        await api.upsertMessages({ sessionId, messages });
    } catch (e) {
        console.error('upsertMessages: failed', e);
    }
};

export const deleteMessage = async (sessionId: string, id: string): Promise<void> => {
    try {
        await api.deleteMessage({ sessionId, id });
    } catch (e) {
        console.error('deleteMessage: failed', e);
    }
};

export const upsertMemory = async (sessionId: string, memory: any[]): Promise<void> => {
    try {
        await api.upsertMemory({ sessionId, memory });
    } catch (e) {
        console.error('upsertMemory: failed', e);
    }
};

export const saveTree = async (sessionId: string, tree: any): Promise<void> => {
    try {
        await api.saveTree({ sessionId, tree });
    } catch (e) {
        console.error('saveTree: failed', e);
    }
};
