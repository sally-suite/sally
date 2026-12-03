import userApi from '@api/user';
import { getAllUserSkills, deleteUserSkill } from './skill';
import { skillCache } from './skill-cache';

export interface UserSkill {
    name: string;
    type?: string;
    displayName?: string;
    description: string;
    instruction: string;
    createdAt?: string;
}

let isSynced = false;

export const syncLocalSkills = async (type?: string) => {
    if (isSynced) return;
    try {
        const localSkills = await getAllUserSkills();
        if (localSkills && localSkills.length > 0) {
            for (const skill of localSkills) {
                await userApi.addSkill({
                    ...skill,
                    type
                });
                await deleteUserSkill(skill.name);
            }
        }
        isSynced = true;
    } catch (error) {
        console.error('Failed to sync local skills to server:', error);
    }
};

export const saveSkill = async (skill: UserSkill) => {
    const result = await userApi.addSkill(skill);
    // Invalidate cache after create so the next fetch is fresh
    skillCache.invalidate(skill.type);
    return result;
//    await saveUserSkill(skill);
};

export const getSkill = async (name: string) => {
    const list = await getSkills();
    return list.find((item) => item.name === name);
};

export const getSkills = async (type?: string) => {
    await syncLocalSkills(type);
    // Use cache to avoid duplicate requests
    return await skillCache.get(type);
};

export const removeSkill = async (name: string) => {
    await userApi.removeSkill(name);
    // Invalidate all caches after delete (skill type is unknown)
    skillCache.invalidate();
};



