import { IUserOrderState } from 'chat-list/types/license';
import { IUserService } from '../types/api/user'

class UserServiceMock implements IUserService {
    login: (license: string) => Promise<string>;
    regist: (email: string) => Promise<string>;
    getEmail: () => Promise<string>;
    getUserProfile: () => Promise<any>;
    setUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    checkUser: () => Promise<IUserOrderState>;
}

export default new UserServiceMock();