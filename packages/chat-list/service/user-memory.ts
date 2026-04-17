import { saveUserMemory, getUserMemory, getAllUserMemories, deleteUserMemory, UserMemory } from './history';

export const saveMemory = async (memory: UserMemory) => {
    return await saveUserMemory(memory);
};

export const getMemory = async (name: string) => {
    return await getUserMemory(name);
};

export const getMemories = async () => {
    return await getAllUserMemories();
};

export const removeMemory = async (name: string) => {
    return await deleteUserMemory(name);
};
