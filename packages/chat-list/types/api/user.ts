import { IUserOrderState } from "chat-list/types/license";
import { IApiLimit, IPlan, IUserMessage, IUserMonthlyQuota } from "chat-list/types/user";
import { IAgent } from "../agent";
import { IConversation } from "../conversation";

export interface IProject {
    id: number;
    name: string;
    description?: string;
    email: string;
    storage: string;
    path?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface IUserSkill {
    id?: number;
    name: string;
    type?: string;
    displayName?: string;
    description?: string;
    instruction?: string;
    email?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface IUserMemory {
    name: string;
    content: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface IUserService {
    login: (license: string) => Promise<string>;
    getEmail: () => Promise<string>;
    setUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    checkUser: () => Promise<IUserOrderState>;
    getPoints?: () => Promise<number>;
    sentMessage?: (message: IUserMessage) => Promise<void>;
    deductPoints?: (message: IUserMessage) => Promise<void>;
    getAgents?: (params: { email: string, type: string }) => Promise<IAgent[]>;
    updateAgent?: (agent: IAgent) => Promise<void>;
    removeAgent?: (id: number) => Promise<void>;
    addAgent?: (agent: IAgent) => Promise<IAgent>;
    getAgent?: (id: string) => Promise<IAgent>;
    getConversation?: (offset?: number, limit?: number) => Promise<IConversation[]>;
    addPlan?: (plan: IPlan) => Promise<void>;
    getPlan?: (id: string) => Promise<IPlan>;
    removePlan?: (id: string) => Promise<void>;
    getPlanList?: () => Promise<IPlan[]>;
    getMonthlyQuota?: () => Promise<IUserMonthlyQuota>;
    getInviteCode?: () => Promise<string>;
    getProjects?: () => Promise<IProject[]>;
    addProject?: (project: Partial<IProject>) => Promise<IProject>;
    removeProject?: (id: number) => Promise<void>;
    updateProject?: (project: Partial<IProject>) => Promise<IProject>;
    getSkills?: (type?: string) => Promise<IUserSkill[]>;
    addSkill?: (skill: Partial<IUserSkill>) => Promise<IUserSkill>;
    removeSkill?: (name: string) => Promise<void>;
}

