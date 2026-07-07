import { IUserOrderState } from 'chat-list/types/license';
import { IUserService, IProject, IUserSkill } from '../types/api/user';
import { IApiLimit, IPlan, IUserMessage, IUserMonthlyQuota } from 'chat-list/types/user';
import { IAgent } from 'chat-list/types/agent';
import { IConversation } from 'chat-list/types/conversation';
import api from './index';

class UserServiceMock implements IUserService {
    login: (license: string) => Promise<string>;
    getEmail: () => Promise<string>;
    setUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    checkUser: () => Promise<IUserOrderState>;
    sentMessage?: (message: IUserMessage) => Promise<void>;
    deductPoints?: (message: IUserMessage) => Promise<void>;
    getAgents = (params: { email: string, type: string }) => {
        return Promise.resolve({} as IAgent[]);
    };
    addAgent = (agent: IAgent) => {
        return Promise.resolve();
    };
    updateAgent = (agent: IAgent) => {
        return Promise.resolve();
    };
    removeAgent = async (id: number) => {
        return Promise.resolve();
    }
    getAgent = (id: string) => {
        return Promise.resolve({} as IAgent);
    };
    getPoints?: () => Promise<number>;
    getConversation = async (): Promise<IConversation[]> => {
        return [];
    };
    addPlan = async (plan: IPlan) => {
        return;
    };
    getPlan = async (id: string): Promise<IPlan> => {
        return null;
    };
    removePlan = async (id: string) => {
        return;
    };
    getPlanList = async (): Promise<IPlan[]> => {
        return;
    };
    getMonthlyQuota = async (): Promise<IUserMonthlyQuota> => {
        return {};
    }
    getInviteCode = async (): Promise<string> => {
        return "";
    }
    getProjects = async (): Promise<IProject[]> => {
        return api.getProjects(null);
    };
    addProject = async (project: Partial<IProject>): Promise<IProject> => {
        return api.addProject(project);
    };
    removeProject = async (id: number): Promise<void> => {
        return api.removeProject({ id });
    };
    updateProject = async (project: Partial<IProject>): Promise<IProject> => {
        return api.updateProject(project);
    };
    getSkills = async (type?: string): Promise<IUserSkill[]> => {
        return api.getSkills({ type });
    };
    addSkill = async (skill: Partial<IUserSkill>): Promise<IUserSkill> => {
        return api.addSkill(skill);
    };
    removeSkill = async (name: string): Promise<void> => {
        return api.removeSkill({ name });
    };
}

export default new UserServiceMock();