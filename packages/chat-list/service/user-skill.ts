import { saveUserSkill, getUserSkill, getAllUserSkills, deleteUserSkill, UserSkill } from './history';

export const saveSkill = async (skill: UserSkill) => {
    return await saveUserSkill(skill);
};

export const getSkill = async (name: string) => {
    return await getUserSkill(name);
};

export const getSkills = async () => {
    return await getAllUserSkills();
};

export const removeSkill = async (name: string) => {
    return await deleteUserSkill(name);
};

