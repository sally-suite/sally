import { IUserOrderState } from 'chat-list/types/license';
import { IUserService } from 'chat-list/types/api/user'
import { sleep, uuid } from 'chat-list/utils';
import api from '@api/index';
import { login } from 'chat-list/service/auth'
import { getLocalStore, setLocalStore } from 'chat-list/local/local'
import { IApiLimit, IUserMessage } from 'chat-list/types/user';
import { IAgent } from 'chat-list/types/agent';

class UserService implements IUserService {
    login: (license: string) => Promise<string> = async (licenseKey: string) => {
        const token = await login(licenseKey)
        return token;
    };
    getEmail = (): Promise<string> => {
        return Promise.resolve('user-email@email.com');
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

        // const result = await api.checkUser(null);
        // debugger;
        // return result;
        return Promise.resolve({
            state: 'paid',
            email: 'user-email@email.com',
            order: null,
            version: 'standard',
            gpt: 1,
            exp: Date.now(),
            gptLimit: 12,
            noApiKey: true,
        } as unknown as IUserOrderState)
    };
    apiLimit?: () => Promise<IApiLimit> = async () => {
        const result = await api.apiLimit(null);
        // debugger;
        return result;
    };
    sentMessage? = async (message: IUserMessage) => {

        // await api.sentMessage(message);
    };
    getAgent = async (id: string) => {
        return getLocalStore(id)
    }
    getAgents = async ({ email, type }: any) => {
        let list = getLocalStore(`agent-list`);
        if (!list) {
            list = [];
            setLocalStore(`agent-list`, []);
        }
        return list.map((id: string) => {
            return getLocalStore(id)
        })
    }
    addAgent = async (agent: IAgent) => {
        agent.id = uuid();
        await setLocalStore(agent.id + '', agent);
        let list = getLocalStore(`agent-list`);
        if (!list) {
            list = [];
        }
        list.push(agent.id);
        setLocalStore(`agent-list`, list);
        return Promise.resolve();
    }
    updateAgent = async (agent: IAgent) => {
        await setLocalStore(agent.id + '', agent)
        return Promise.resolve();
    }
    getPoints = async () => {
        return 99999999999;
    }

}

export default new UserService();