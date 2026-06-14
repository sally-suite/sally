import userApi from '@api/user';
import { getAllUserSkills, deleteUserSkill, saveUserSkill } from './history';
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
    // 新建技能后，失效缓存，下次获取时重新拉取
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
    // 走缓存，避免重复请求
    return await skillCache.get(type);
};

export const removeSkill = async (name: string) => {
    await userApi.removeSkill(name);
    // 删除技能后，失效所有缓存（因为不知道这个技能属于哪个 type）
    skillCache.invalidate();
};



