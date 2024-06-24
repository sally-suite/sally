



import { ChatState, ITool } from 'chat-list/types/plugin';
import descriptiont from './description.md'
import { chatByPrompt } from 'chat-list/service/message';
import { buildChatMessage } from 'chat-list/utils';
import { IChatResult } from 'chat-list/types/chat';
import docApi from '@api/doc'

export const main: ITool['func'] = async ({ input, context }: { input: string, context: ChatState }): Promise<any> => {
    const text = await docApi.getSelectedText();
    if (!text) {
        return `No text selected`;
    }
    const resMsg = buildChatMessage('', 'text');
    let isAppend = false;
    const result = await chatByPrompt(`user selected text:\n${text}`, input, { stream: true, temperature: 0.8 }, (done: boolean, res: IChatResult) => {
        if (!isAppend) {
            resMsg.content = res.content;
            context.appendMsg(resMsg);
            isAppend = true;
        } else {
            resMsg.content = res.content;
            context.updateMsg(resMsg._id, resMsg)
        }
    });
    return result.content;
}

export default {
    "name": "improve_writing",
    "description": descriptiont,
    "parameters": {
        "type": "object",
        "properties": {
            "input": {
                "type": "string",
                "description": `Content user input`
            }
        },
        "required": [
            "input"
        ],
    },
    func: main
} as unknown as ITool;