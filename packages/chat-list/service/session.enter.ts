import api from '@api/index';
import { debounce } from 'chat-list/utils';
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

const saveSessionToDB = async (session: Session): Promise<void> => {
    try {
        await api.syncSession({ ...session, docType: session.docType || currentDocType });
        if (typeof window !== 'undefined') {
            window.dispatchEvent(
                new CustomEvent('chat_history_changed', {
                    detail: { id: session.id, existing: true },
                })
            );
        }
    } catch (e) {
        console.error('saveSession(sync_session): failed', e);
    }
};

export const saveSession = debounce(saveSessionToDB, 500);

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
