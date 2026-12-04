

import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";

export const main: ITool['func'] = async ({ context }: { context: ChatState }): Promise<any> => {
    return await docApi.getComments();
};

export default {
    "name": "get_comments",
    "description": "Get comments from document.",
    "parameters": {
        "type": "object",
        "properties": {},
        "required": []
    },
    func: main
} as unknown as ITool;