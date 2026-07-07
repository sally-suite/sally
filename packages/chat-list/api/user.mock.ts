import { IUserOrderState } from 'chat-list/types/license';
import { IUserService, IProject } from '../types/api/user';
import { sleep } from 'chat-list/utils';
import { login } from 'chat-list/service/auth';
import { IApiLimit, IPlan, IUserMessage, IUserMonthlyQuota } from 'chat-list/types/user';
import { IAgent } from 'chat-list/types/agent';
import { IConversation } from 'chat-list/types/conversation';

class UserServiceMock implements IUserService {
    mockProjects: IProject[] = [
        {
            id: 1,
            name: "Default Project",
            description: "This is a default mock project",
            email: "hongyin163@gmail.com",
            storage: "local",
            path: "/users/local/project-1",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        }
    ];

    login: (license: string) => Promise<string> = async (licenseKey: string) => {
        const token = await login(licenseKey);
        return token;
    };
    getEmail = (): Promise<string> => {
        return Promise.resolve('hongyin163@gmail.com');
    };
    setUserProperty: (key: string, value: string) => Promise<void> = async () => {
        await sleep();
        return Promise.resolve();
    };
    getUserProperty: (key: string) => Promise<string> = async (key: string) => {
        const store: any = {
            'OPENAI_API_MODEL': "gpt-3.5-turbo"
        };
        return store[key] || "";
    };
    checkUser = async (): Promise<IUserOrderState> => {
        await sleep();
        return Promise.resolve({
            state: 'free',
            email: 'hongyin163@gmail.com',
            order: null,
            version: 'standard',
            gpt: 0,
            exp: Date.now(),
            gptLimit: 12,
            noApiKey: true,
        } as unknown as IUserOrderState);
    };
    sentMessage = async (message: IUserMessage) => {
        console.log(message);
        return;
    };
    deductPoints: (message: IUserMessage) => Promise<void> = async (message) => {
        console.log(message);
        return;
    };
    getAgent = (id: string) => {
        return Promise.resolve({} as IAgent[]);
    };
    getAgents = (email: string) => {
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
    getPoints = () => {
        return Promise.resolve(30000);
    };
    getConversation = async (): Promise<IConversation[]> => {
        return [];
    };
    addPlan = async (plan: IPlan) => {
        return;
    };
    getPlan = async (id: string) => {
        return;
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
        await sleep();
        return this.mockProjects;
    };
    addProject = async (project: Partial<IProject>): Promise<IProject> => {
        await sleep();
        const newProj: IProject = {
            id: this.mockProjects.length + 1,
            name: project.name || "Untitled Project",
            description: project.description || "",
            email: "hongyin163@gmail.com",
            storage: project.storage || "local",
            path: project.path || "",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        this.mockProjects.push(newProj);
        return newProj;
    };
    removeProject = async (id: number): Promise<void> => {
        await sleep();
        this.mockProjects = this.mockProjects.filter(p => p.id !== id);
        return Promise.resolve();
    };
    updateProject = async (project: Partial<IProject>): Promise<IProject> => {
        await sleep();
        const idx = this.mockProjects.findIndex(p => p.id === project.id);
        if (idx === -1) {
            return Promise.reject(new Error('Project not found'));
        }
        this.mockProjects[idx] = {
            ...this.mockProjects[idx],
            ...project,
            updatedAt: new Date().toISOString(),
        } as IProject;
        return this.mockProjects[idx];
    };
}

export default new UserServiceMock();