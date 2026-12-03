import { IUserOrderState } from 'chat-list/types/license';
import { IProject, IUserService, IUserSkill } from 'chat-list/types/api/user'
import api from './index';
import { login } from 'chat-list/service/auth'
import { getLocalStore, setLocalStore } from 'chat-list/local/local'
import { IUserMessage, IUserMonthlyQuota } from 'chat-list/types/user';
import { IAgent } from 'chat-list/types/agent';

class UserService implements IUserService {
    login: (license: string) => Promise<string> = async (licenseKey: string) => {
        const token = await login(licenseKey)
        return token;
    };
    getEmail = (): Promise<string> => {
        return Promise.resolve('');
    };
    setUserProperty: (key: string, value: string) => Promise<void> = async (key: string, value: string) => {
        // await sleep()
        setLocalStore(key, value)
        return Promise.resolve();
    };
    getUserProperty: (key: string) => Promise<string> = async (key: string) => {
        const value = getLocalStore(key) as unknown as string;
        return Promise.resolve(value);
    };
    checkUser = async (): Promise<IUserOrderState> => {
        // await sleep();
        const result = await api.checkUser(null);
        // debugger;
        return result;
    };
    sentMessage? = async (message: IUserMessage) => {
        // await api.sentMessage(message);
    };
    getAgent = async (id: string) => {
        return await api.getAgent({ id });
    }
    getAgents = async ({ email, type }: any) => {
        return await api.getAgents({ email, type });
    }
    addAgent = async (agent: IAgent) => {
        await api.addAgent(agent);
        return Promise.resolve();
    }
    updateAgent = async (agent: IAgent) => {
        await api.updateAgent(agent)
        return Promise.resolve();
    }
    getPoints = async () => {
        return await api.getPoints({});
    }
    getConversation = async () => {
        return await api.getConversation({
            offset: 0
        });
    }
    getMonthlyQuota = async (): Promise<IUserMonthlyQuota> => {
        return await api.getMonthlyQuota({});
    }
    getInviteCode = async (): Promise<string> => {
        return await api.getInviteCode({});
    }
    getProjects = async (
        _params?: unknown,
        config?: import('chat-list/utils/request').RequestConfig,
    ): Promise<IProject[]> => {
        return api.getProjects({}, config);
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
    getProjectMembers = async (projectId: number): Promise<{ email: string; role: string }[]> => {
        return api.getProjectMembers({ projectId });
    };
    addProjectMember = async (body: {
        projectId: number;
        memberEmail: string;
        role?: 'editor' | 'viewer';
    }): Promise<unknown> => {
        return api.addProjectMember(body);
    };
    removeProjectMember = async (body: {
        projectId: number;
        memberEmail: string;
    }): Promise<unknown> => {
        return api.removeProjectMember(body);
    };
    getProjectSharePreview = async (projectId: number) => {
        return api.getProjectSharePreview({ projectId });
    };
    requestProjectAccess = async (body: {
        projectId: number;
        role?: 'editor' | 'viewer';
        message?: string;
    }) => {
        return api.requestProjectAccess(body);
    };
    getProjectAccessRequests = async (projectId: number) => {
        return api.getProjectAccessRequests({ projectId });
    };
    approveProjectAccess = async (body: {
        projectId: number;
        requesterEmail: string;
        role?: 'editor' | 'viewer';
    }) => {
        return api.approveProjectAccess(body);
    };
    rejectProjectAccess = async (body: {
        projectId: number;
        requesterEmail: string;
    }) => {
        return api.rejectProjectAccess(body);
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

export default new UserService();