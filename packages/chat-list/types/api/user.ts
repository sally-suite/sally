import { IUserOrderState } from "chat-list/types/license";
import { IApiLimit } from "chat-list/types/user";


export interface IUserService {
    login: (license: string) => Promise<string>;
    getEmail: () => Promise<string>;
    setUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    checkUser: () => Promise<IUserOrderState>;
    apiLimit?: () => Promise<IApiLimit>;
}
