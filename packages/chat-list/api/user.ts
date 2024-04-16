import { IUserOrderState } from 'chat-list/types/license';
import { IUserService } from '../types/api/user'
import { IApiLimit, IUserMessage } from 'chat-list/types/user';
import { IAgent } from 'chat-list/types/agent';
import { IConversation } from 'chat-list/types/conversation';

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
    }
    addAgent = (agent: IAgent) => {
        return Promise.resolve();
    }
    updateAgent = (agent: IAgent) => {
        return Promise.resolve();
    }
    getAgent = (id: string) => {
        return Promise.resolve({} as IAgent);
    }
    getPoints?: () => Promise<number>;
    getConversation = async (): Promise<IConversation[]> => {
        return []
    }
}

export default new UserServiceMock();