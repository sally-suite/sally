import api from '@api/index';
import { Session, SubRunInfo } from './db';
import { saveSession as coreSaveSession, setSyncDocType } from './session-sync-core';

export type { Session, SubRunInfo };

/**
 * Desk session service — talks to the local desk-chat server OR the remote
 * enterprise server, whichever the active project's BackendScope resolves to.
 *
 * Writes use the shared incremental protocol (session-sync-core): metadata
 * save + per-message upserts + memory/tree hash-diffed saves, with automatic
 * fallback to the legacy full-blob `save_session` when the server does not
 * expose the granular routes. Public API is identical to the legacy version,
 * so callers (chatContext, session-list, nav-left, tools) work unchanged.
 */

// ── Session CRUD ────────────────────────────────────────────────

export const initDB = async (_docType: string): Promise<void> => {
    // No-op: backed by server API. docType is recorded for enterprise servers
    // that partition sessions by document type.
    setSyncDocType(_docType);
};

export const saveSession = coreSaveSession;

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
        return await api.getAllSessions() || [];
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
        return await api.getSessions({ offset, limit, projectId }) || [];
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
        return await api.searchSessions({ keyword, field, projectId }) || [];
    } catch (e) {
        console.error('searchSessions: failed', e);
    }
    return [];
};

// ── Sub-agent delegation (design §6.6) ─────────────────────────────────
// Served by servers that implement the delegate API (enterprise-chat); the desk
// server without delegate support just yields an empty list via the catch below.

export const getSubRuns = async (parentSessionId: string): Promise<SubRunInfo[]> => {
    try {
        return await api.subRuns({ parentSessionId }) || [];
    } catch (e) {
        console.error('getSubRuns: failed', e);
    }
    return [];
};