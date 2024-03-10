
import { IUserService } from "chat-list/types/api/user";

const funs = [
    'getEmail',
    'setUserProperty',
    'getUserProperty',
    'checkUser',
    'updateApiLimit',
    'sentMessage',
    'deductPoints',
    'getAgents',
    'addAgent',
    'getAgent',
    'updateAgent',
    'getPoints'
];

const obj = funs.reduce((pre, cur) => {
    return {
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
        ...pre,
    };
}, {});

export default obj as IUserService;
