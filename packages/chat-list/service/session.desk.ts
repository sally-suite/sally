import api from '@api/index';
import { debounce } from 'chat-list/utils';
import { Session } from './db';

export type { Session };

// ── Session CRUD ────────────────────────────────────────────────

export const initDB = async (_docType: string): Promise<void> => {
    // No-op: backed by server API
};

const saveSessionToDB = async (session: Session): Promise<void> => {
    try {
        await api.saveSession(session);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(
                new CustomEvent('chat_history_changed', {
                    detail: { id: session.id, existing: true },
                })
            );
        }
    } catch (e) {
        console.error('saveSession: failed', e);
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