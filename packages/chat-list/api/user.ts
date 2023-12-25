import { IUserOrderState } from 'chat-list/types/license';
import { IUserService } from '../types/api/user'
import { IApiLimit } from 'chat-list/types/user';

class UserServiceMock implements IUserService {
    login: (license: string) => Promise<string>;
    getEmail: () => Promise<string>;
    setUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    checkUser: () => Promise<IUserOrderState>;
    apiLimit?: () => Promise<IApiLimit>;
}

export default new UserServiceMock();