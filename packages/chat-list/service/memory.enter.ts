import api from '@api/index';
import { UserMemory } from './db';

export type { UserMemory };

// ── User Memory CRUD ────────────────────────────────────────────

export const saveUserMemory = async (memory: UserMemory): Promise<void> => {
    try {
        await api.addMemory(memory);
    } catch (e) {
        console.error('saveUserMemory: failed', e);
        throw e;
    }
};

export const getUserMemory = async (name: string): Promise<UserMemory | undefined> => {
    try {
        return await api.getMemories({ name });
    } catch (e) {
        console.error('getUserMemory: failed', e);
    }
    return undefined;
};

export const getAllUserMemories = async (): Promise<UserMemory[]> => {
    try {
        return await api.getMemories({}) || [];
    } catch (e) {
        console.error('getAllUserMemories: failed', e);
    }
    return [];
};

export const deleteUserMemory = async (name: string): Promise<void> => {
    try {
        await api.removeMemory({ name });
    } catch (e) {
        console.error('deleteUserMemory: failed', e);
        throw e;
    }
};