import api from '@api/index';
import { Session } from './db';

/**
 * Shared incremental session-sync core, used by `session.desk.ts` (desk build)
 * and `session.enter.ts` (enterprise build).
 *
 * Protocol (identical against both backends — desk-chat server implements the
 * same granular routes over its JSON blob schema):
 *   1. metadata  → `/history/save_session` (messages: [] / memory: [] / tree: null)
 *   2. messages  → only NEW messages (diff by client `_id`) → `/history/upsert_messages`
 *   3. deletions → missing `_id`s → `/history/delete_message` (or fullSync if many)
 *   4. memory    → only when content changed → `/history/upsert_memory`
 *   5. tree      → only when content changed → `/history/save_tree`
 *   bootstrap    → `/history/sync_session` full sync on first save of a run
 *
 * Capability probing: if the granular endpoints are not available (old server),
 * the first failure falls back to the legacy full-blob `/save_session` path.
 * Only one session service module is loaded per build, so module-level state
 * here is safe.
 */

interface SyncSnapshot {
    msgIds: Set<string>;
    memoryHash: string;
    treeHash: string;
}

const lastSyncMap = new Map<string, SyncSnapshot>();
const retryTimers = new Map<string, any>();
const pendingSaves = new Map<string, { session: Session; timer: any }>();

/** false = server does not support granular endpoints → legacy full-blob path */
let serverSupportsIncremental: boolean | null = null;

let currentDocType = '';

export const setSyncDocType = (docType: string): void => {
    currentDocType = docType || '';
};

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

const dispatchHistoryChanged = (session: Session) => {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent('chat_history_changed', {
                detail: { id: session.id, existing: true },
            })
        );
    }
};

const RETRY_DELAYS = [3000, 10000, 30000];
/** If more than this many messages vanished since last sync, resync fully. */
const MASS_DELETE_THRESHOLD = 20;

const scheduleRetry = (session: Session, attempt: number) => {
    if (attempt >= RETRY_DELAYS.length) {
        console.error('session-sync: giving up after retries for', session.id);
        return;
    }
    if (retryTimers.has(String(session.id))) return; // a newer save already queued
    const timer = setTimeout(async () => {
        retryTimers.delete(String(session.id));
        try {
            await fullSync(session);
            dispatchHistoryChanged(session);
        } catch (e) {
            console.error('session-sync: retry failed', e);
            scheduleRetry(session, attempt + 1);
        }
    }, RETRY_DELAYS[attempt]);
    retryTimers.set(String(session.id), timer);
};

export const fullSync = async (session: Session): Promise<void> => {
    if (serverSupportsIncremental === false) {
        // Legacy backend: full-blob save_session is the only write path.
        await api.saveSession(session);
        return;
    }
    // Server discards images — never upload base64 payloads for nothing.
    await api.syncSession({
        ...session,
        images: null,
        docType: (session as any).docType || currentDocType,
    } as any);
    const messages = (session.messages || []).filter((m: any) => m && m.type !== 'card');
    lastSyncMap.set(String(session.id), snapshotOf(messages, session.memory || [], (session as any).tree));
};

const legacyFullSave = async (session: Session): Promise<void> => {
    await api.saveSession(session);
    const messages = (session.messages || []).filter((m: any) => m && m.type !== 'card');
    lastSyncMap.set(String(session.id), snapshotOf(messages, session.memory || [], (session as any).tree));
};

function sameSnapshot(a: SyncSnapshot, b: SyncSnapshot): boolean {
    if (a.memoryHash !== b.memoryHash || a.treeHash !== b.treeHash) return false;
    if (a.msgIds.size !== b.msgIds.size) return false;
    for (const id of a.msgIds) {
        if (!b.msgIds.has(id)) return false;
    }
    return true;
}

const doSave = async (session: Session): Promise<void> => {
    const id = String(session.id);
    const messages = (session.messages || []).filter((m: any) => m && m.type !== 'card');
    const prev = lastSyncMap.get(id);

    if (serverSupportsIncremental === false) {
        await legacyFullSave(session);
        dispatchHistoryChanged(session);
        return;
    }

    try {
        // 0. Probe once per app run: old servers without granular routes get a
        //    legacy full-blob save instead of the incremental protocol.
        if (serverSupportsIncremental === null) {
            try {
                await (api as any).historyCapabilities();
                serverSupportsIncremental = true;
            } catch {
                serverSupportsIncremental = false;
                await legacyFullSave(session);
                dispatchHistoryChanged(session);
                return;
            }
        }

        // 1. Metadata only (small payload). Empty legacy JSON columns keep the
        //    row small — real data lives in split tables / merged blobs.
        await api.saveSession({
            id: session.id,
            agent: session.agent,
            model: session.model,
            input: session.input,
            messages: [],
            memory: [],
            images: null,
            tasks: session.tasks || [],
            // Undefined on chat-flow autosaves → server keeps the stored pin;
            // explicit true/false (pin toggle) updates it.
            pinned: session.pinned,
            projectId: (session as any).projectId,
            docType: (session as any).docType || currentDocType,
            docId: (session as any).docId,
            docName: (session as any).docName,
            tree: null,
        } as any);

        if (!prev) {
            // First save in this app run: bootstrap via full sync so server-side
            // state is guaranteed to match the client.
            await fullSync(session);
        } else {
            const next = snapshotOf(messages, session.memory || [], (session as any).tree);
            if (!sameSnapshot(prev, next)) {
                // 2. New/updated messages only
                const newMessages = messages.filter((m: any) => !prev.msgIds.has(msgKey(m)));
                if (newMessages.length) {
                    await api.upsertMessages({ sessionId: session.id, messages: newMessages });
                }
                // 3. Deletions: `_id`s that vanished since the last sync. A mass
                //    deletion is cheaper and safer as a single full rebuild.
                const removed = [...prev.msgIds].filter((k) => !k.startsWith('__anon_') && !next.msgIds.has(k));
                if (removed.length > MASS_DELETE_THRESHOLD) {
                    await fullSync(session);
                    dispatchHistoryChanged(session);
                    return;
                }
                for (const removedId of removed) {
                    await api.deleteMessage({ sessionId: session.id, id: removedId });
                }
                // 4. Memory (replace-style, but only when it actually changed)
                if (next.memoryHash !== prev.memoryHash) {
                    await api.upsertMemory({ sessionId: session.id, memory: session.memory || [] });
                }
                // 5. Tree (only when it actually changed)
                if ((session as any).tree && next.treeHash !== prev.treeHash) {
                    await api.saveTree({ sessionId: session.id, tree: (session as any).tree });
                }
                lastSyncMap.set(id, next);
            }
        }
        dispatchHistoryChanged(session);
    } catch (e) {
        console.error('session-sync(incremental): failed, falling back to full sync', e);
        try {
            await fullSync(session);
            dispatchHistoryChanged(session);
        } catch (e2) {
            console.error('session-sync(full sync): failed, queued for retry', e2);
            scheduleRetry(session, 0);
        }
    }
};

// ── Debounce with flush, keyed per session ──────────────────────
// A single global debounce could swallow another conversation's save when the
// user switches sessions quickly; manage our own timers instead.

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

export const flushPendingSaves = (): void => {
    for (const [, entry] of pendingSaves.entries()) {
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