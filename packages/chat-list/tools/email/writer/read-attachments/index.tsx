



import { ChatState, ITool } from 'chat-list/types/plugin';
import descriptiont from './description.md';
import docApi from '@api/email';
import { IChatMessage } from 'chat-list/types/message';
// import { chatByPrompt } from 'chat-list/service/message';

export const main: ITool['func'] = async ({ message, context }: { message: IChatMessage, context: ChatState }): Promise<any> => {
    // const { showMessage } = context;
    const attachments = await docApi.getAttachments();

    if (!attachments || attachments.length == 0) {
        return `No email attachment in current email.`;
    }
    return `Email attachments:\n\n ${JSON.stringify(attachments, null, 2)}`;
};

export default {
    "name": "read_attachments",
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