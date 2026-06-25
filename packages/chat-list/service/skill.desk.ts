import api from '@api/index';
import { UserSkill } from './db';

export type { UserSkill };

// ── User Skill CRUD ─────────────────────────────────────────────

export const saveUserSkill = async (skill: UserSkill): Promise<void> => {
    try {
        await api.addSkill(skill);
    } catch (e) {
        console.error('saveUserSkill: failed', e);
    }
};

export const getUserSkill = async (name: string): Promise<UserSkill | undefined> => {
    const skills = await getAllUserSkills();
    return skills.find((s) => s.name === name);
};

export const getAllUserSkills = async (): Promise<UserSkill[]> => {
    try {
        return await api.getSkills({}) || [];
    } catch (e) {
        console.error('getAllUserSkills: failed', e);
    }
    return [];
};

export const deleteUserSkill = async (name: string): Promise<void> => {
    try {
        await api.removeSkill({ name });
    } catch (e) {
        console.error('deleteUserSkill: failed', e);
    }
};