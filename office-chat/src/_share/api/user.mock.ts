import { IUserOrderState } from 'chat-list/types/license';
import { IProject, IUserService, IUserSkill } from 'chat-list/types/api/user'
import api from '@api/index';
import { login } from 'chat-list/service/auth'
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { IUserMessage, IUserMonthlyQuota } from 'chat-list/types/user';
import { IAgent } from 'chat-list/types/agent';

class UserServiceMock implements IUserService {
    login: (license: string) => Promise<string> = async (licenseKey: string) => {
        const token = await login(licenseKey)
        return token;
    };
    getEmail = (): Promise<string> => {
        return Promise.resolve('hongyin163@gmail.com');
    };
    setUserProperty: (key: string, value: string) => Promise<void> = async (key: string, value: string) => {
        // await sleep()
        setLocalStore(key, value)
        return Promise.resolve();
    };
    getUserProperty: (key: string) => Promise<string> = async (key: string) => {
        // const store: any = {
        //     'OPENAI_API_MODEL': "gpt-3.5-turbo"
        // }
        // return store[key] || ""
        const value = getLocalStore(key) as unknown as string;
        return Promise.resolve(value);
    };
    checkUser = async (): Promise<IUserOrderState> => {
        // await sleep();
        // debugger;
        const result = await api.checkUser({});
        // // debugger;
        return result;
        // return Promise.resolve({
        //     state: 'free',
        //     email: 'hongyin163@gmail.com',
        //     order: null,
        //     version: 'standard',
        //     gpt: 0,
        //     exp: Date.now(),
        //     gptLimit: 12,
        //     noApiKey: true,
        //     points: 10,

        // } as unknown as IUserOrderState)
    };
    sentMessage: (message: IUserMessage) => Promise<void> = async (message) => {
        console.log(message)
        return;
    };
    deductPoints: (message: IUserMessage) => Promise<void> = async (message) => {
        console.log(message)
        return;
    };
    getAgent = async (id: string) => {
        return await api.getAgent({ id });
        // return null;
    }
    getAgents = async ({ email, type }: any) => {
        return await api.getAgents({ email, type });
        // return [];
    }
    addAgent = async (agent: IAgent) => {
        return await api.addAgent(agent);
        // return Promise.resolve();
    }
    updateAgent = async (agent: IAgent) => {
        await api.updateAgent(agent)
        // return Promise.resolve();
    }
    removeAgent = async (id: number) => {
        await api.removeAgent({
            id
        })
    }
    getPoints = async () => {
        return await api.getPoints({});
        // return 1000;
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
    getProjects = async (): Promise<IProject[]> => {
        return api.getProjects(null);
    };
    addProject = async (project: Partial<IProject>): Promise<IProject> => {
        return api.addProject(project);
    };
    removeProject = async (id: number): Promise<void> => {
        return api.removeProject({ id });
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