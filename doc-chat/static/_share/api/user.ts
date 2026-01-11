

import { IUserOrderState } from 'chat-list/types/license';
import { IUserService } from 'chat-list/types/api/user'
import api from '@api/index';
import { login } from 'chat-list/service/auth'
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
        // setLocalStore(key, value)
        return Promise.resolve();
    };
    getUserProperty: (key: string) => Promise<string> = async (key: string) => {
        // const store: any = {
        //     'OPENAI_API_MODEL': "gpt-3.5-turbo"
        // }
        // return store[key] || ""
        // const value = getLocalStore(key) as unknown as string;
        return Promise.resolve("");
    };
    checkUser = async (): Promise<IUserOrderState> => {
        // await sleep();
        console.log('checkUser')
        const result = await api.checkUser(null);
        // debugger;
        return result;
        // return Promise.resolve({
        //     state: 'paid',
        //     email: 'hongyin163@gmail.com',
        //     order: null,
        //     version: 'standard',
        //     gpt: 0,
        //     exp: Date.now(),
        //     gptLimit: 12,
        //     noApiKey: true,
        // } as unknown as IUserOrderState)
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
    getMonthlyQuota = async (): Promise<IUserMonthlyQuota> => {
        return await api.getMonthlyQuota({});
    }
    getInviteCode = async (): Promise<string> => {
        return await api.getInviteCode({});
    }

}

const service = new UserService();

const funs = [
    // 'getEmail',
    // 'setUserProperty',
    // 'getUserProperty',
    'checkUser',
    // 'sentMessage',
    // 'deductPoints',
    // 'getAgents',
    // 'addAgent',
    // 'getAgent',
    // 'updateAgent',
    // 'getPoints'
];

const obj = funs.reduce((pre, cur) => {
    return {
        ...pre,
        [cur]: (...args: any[]) =>
            new Promise((resolve, reject) => {
                google.script.run
                    .withSuccessHandler((result: any) => {
                        resolve(result);
                    })
                    .withFailureHandler((error: any) => {
                        reject(error);
                    })
                [cur](...args);
            }),
    };
}, service);

export default obj as IUserService;
