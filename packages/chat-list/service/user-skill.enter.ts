import userApi from '@api/user';
import { skillCache } from './skill-cache';

export interface UserSkill {
    id?: number;
    email?: string;
    name: string;
    type?: string;
    displayName?: string;
    description: string;
    instruction: string;
    createdAt?: string;
    listingStatus?: string;
}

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
    // await syncLocalSkills(type);
    // Use cache to avoid duplicate requests
    // return await skillCache.get(type);
    return await userApi.getSkills(type);
};

export const removeSkill = async (name: string) => {
    await userApi.removeSkill(name);
    // Invalidate all caches after delete (skill type is unknown)
    skillCache.invalidate();
};



