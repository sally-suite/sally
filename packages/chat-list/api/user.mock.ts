import { IUserOrderState } from 'chat-list/types/license';
import { IUserService } from '../types/api/user'
import { sleep } from 'chat-list/utils';
import { login } from '@api/auth'

class UserServiceMock implements IUserService {
    login: (license: string) => Promise<string> = async (licenseKey: string) => {
        const token = await login(licenseKey)
        return token;
    };
    regist: (email: string) => Promise<string> = () => {
        return Promise.resolve('');
    };
    getEmail = (): Promise<string> => {
        return Promise.resolve('hongyin163@gmail.com');
    };
    getUserProfile: () => Promise<any>;
    setUserProperty: (key: string, value: string) => Promise<void> = async () => {
        await sleep()
        return Promise.resolve();
    };
    getUserProperty: (key: string) => Promise<string> = async (key: string) => {
        const store: any = {
            'OPENAI_API_MODEL': "gpt-3.5-turbo"
        }
        return store[key] || ""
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
        } as unknown as IUserOrderState)
    };
}

export default new UserServiceMock();