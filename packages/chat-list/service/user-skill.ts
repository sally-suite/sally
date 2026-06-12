import userApi from '@api/user';
import { getAllUserSkills, deleteUserSkill, saveUserSkill } from './history';

export interface UserSkill {
    name: string;
    type?: string;
    displayName?: string;
    description: string;
    instruction: string;
    createdAt?: string;
}

let isSynced = false;

export const syncLocalSkills = async () => {
    if (isSynced) return;
    try {
        const localSkills = await getAllUserSkills();
        if (localSkills && localSkills.length > 0) {
            for (const skill of localSkills) {
                await userApi.addSkill(skill);
                await deleteUserSkill(skill.name);
            }
        }
        isSynced = true;
    } catch (error) {
        console.error('Failed to sync local skills to server:', error);
    }
};

export const saveSkill = async (skill: UserSkill) => {
    return await userApi.addSkill(skill);
//    await saveUserSkill(skill);
};

export const getSkill = async (name: string) => {
    const list = await getSkills();
    return list.find((item) => item.name === name);
};

export const getSkills = async (type?: string) => {
    await syncLocalSkills();
    return await userApi.getSkills(type);
};

export const removeSkill = async (name: string) => {
    return await userApi.removeSkill(name);
};


