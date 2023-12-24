import { IUserOrderState } from "chat-list/types/license";


export interface IUserService {
    login: (license: string) => Promise<string>;
    getEmail: () => Promise<string>;
    getUserProfile: () => Promise<any>;
    setUserProperty: (key: string, value: string) => Promise<void>;
    getUserProperty: (key: string) => Promise<string>;
    checkUser: () => Promise<IUserOrderState>;
}
