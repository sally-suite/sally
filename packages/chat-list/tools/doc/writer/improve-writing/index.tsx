



import { ChatState, ITool } from 'chat-list/types/plugin';
import descriptiont from './description.md'
import { chatByPrompt } from 'chat-list/service/message';
import { buildChatMessage } from 'chat-list/utils';
import { IChatResult } from 'chat-list/types/chat';
import docApi from '@api/doc'
import { IChatMessage } from 'chat-list/types/message';

export const main: ITool['func'] = async ({ message, context }: { message: IChatMessage, context: ChatState }): Promise<any> => {
    const text = await docApi.getSelectedText();
    if (!text) {
        return `No text selected`;
    }
    return text;
    // const resMsg = buildChatMessage('', 'text');
    // let isAppend = false;
    // const result = await chatByPrompt(`user selected text:\n${text}`, message.content, { stream: true, temperature: 0.8 }, (done: boolean, res: IChatResult) => {
    //     if (!isAppend) {
    //         resMsg.content = res.content;
    //         context.appendMsg(resMsg);
    //         isAppend = true;
    //     } else {
    //         resMsg.content = res.content;
    //         context.updateMsg(resMsg._id, resMsg)
    //     }
    // });
    // return result.content;
}

export default {
    "name": "improve_writing",
    "description": descriptiont,
    "parameters": {
        "type": "object",
        "properties": {
            "empty": {
                "type": "string",
                "description": `empty`
            }
        },
        "required": [],
    },
    func: main
} as unknown as ITool;