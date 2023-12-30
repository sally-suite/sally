import { IUserOrderState } from 'chat-list/types/license';
import { IUserService } from '../types/api/user'
import { IApiLimit, IUserMessage } from 'chat-list/types/user';

class UserServiceMock implements IUserService {
    login: (license: string) => Promise<string>;
    getEmail: () => Promise<string>;
    setUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    checkUser: () => Promise<IUserOrderState>;
    apiLimit?: () => Promise<IApiLimit>;
    sentMessage?: (message: IUserMessage) => Promise<void>;
    deductPoints?: (message: IUserMessage) => Promise<void>;
}

export default new UserServiceMock();