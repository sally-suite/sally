
import { IGptService } from "chat-list/types/api/gpt";

const funs = [
    'chat',
    'completions',
    'speechToText',
    'embeddings'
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

export default obj as IGptService;
