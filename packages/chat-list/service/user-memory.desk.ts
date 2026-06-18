import api from '@api/index';
import { IUserMemory } from 'chat-list/types/api/user';

export const saveMemory = async (memory: IUserMemory) => {
    const res = await api.addMemory(memory);

    return res;
};

export const getMemory = async (name: string) => {
    const res = await api.getMemories({ name });
    return res;
};

export const getMemories = async () => {
    const res = await api.getMemories({});
    return res;
};

export const removeMemory = async (name: string) => {
    const res = await api.removeMemory({ name });
    return res;
};