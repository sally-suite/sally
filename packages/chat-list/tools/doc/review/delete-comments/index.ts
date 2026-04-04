import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";

export const main: ITool['func'] = async ({ ids, context }: { ids?: string[], context: ChatState }): Promise<any> => {
    return await docApi.deleteComments(ids);
};

export default {
    "name": "delete_comments",
    "description": "Delete all or specific comments from document. If no IDs are provided, all comments will be deleted.",
    "parameters": {
        "type": "object",
        "properties": {
            "ids": {
                "type": "array",
                "description": "Optional list of comment IDs to delete. If not provided, all comments will be deleted.",
                "items": {
                    "type": "string"
                }
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;
