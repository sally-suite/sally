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
    /** Desk hybrid: which API host owns this project (`local` = desk-chat, `remote` = enterprise). */
    backend?: 'local' | 'remote' | 'desktop';
    /** Desk build only: model source owning this project (`ent:<id>` for enterprise servers). */
    sourceId?: string;
    /** Desk build only: display label of the owning source. */
    sourceLabel?: string;
    /** Relay: owning desktop device id (backend === 'desktop', enterprise web / mobile). */
    deviceId?: string;
    /**
     * 默认项目标记：默认项目不落库（事实源在各后端的默认沙箱配置），由后端在
     * 列表 handler 读时合成成 id=0 的首行。判断请走 isDefaultProject()，
     * 不要直接写 id === 0 —— 电脑端的默认项与企业端的默认项 id 相同。
     */
    isDefault?: boolean;
    shared?: boolean;
    accessRole?: string;
    ownerEmail?: string;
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
    getProjectMembers?: (projectId: number) => Promise<{ email: string; role: string }[]>;
    addProjectMember?: (body: {
        projectId: number;
        memberEmail: string;
        role?: 'editor' | 'viewer';
    }) => Promise<unknown>;
    removeProjectMember?: (body: {
        projectId: number;
        memberEmail: string;
    }) => Promise<unknown>;
    getProjectSharePreview?: (projectId: number) => Promise<{
        projectId: number;
        name: string;
        ownerEmail: string;
        access: 'owner' | 'member' | 'pending' | 'none';
        pendingRole?: 'editor' | 'viewer';
    }>;
    requestProjectAccess?: (body: {
        projectId: number;
        role?: 'editor' | 'viewer';
        message?: string;
    }) => Promise<unknown>;
    getProjectAccessRequests?: (projectId: number) => Promise<
        { requesterEmail: string; requestedRole: string; message: string | null }[]
    >;
    approveProjectAccess?: (body: {
        projectId: number;
        requesterEmail: string;
        role?: 'editor' | 'viewer';
    }) => Promise<unknown>;
    rejectProjectAccess?: (body: {
        projectId: number;
        requesterEmail: string;
    }) => Promise<unknown>;
    getSkills?: (type?: string) => Promise<IUserSkill[]>;
    addSkill?: (skill: Partial<IUserSkill>) => Promise<IUserSkill>;
    removeSkill?: (name: string) => Promise<void>;
}

