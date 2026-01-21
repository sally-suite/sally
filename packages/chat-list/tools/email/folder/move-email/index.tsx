import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { sleep } from 'chat-list/utils';

export const main: ITool['func'] = async ({ context, ...args }) => {
    const { emailIds = [], folderId } = args as any;
    const batchSize = 5;
    try {
        for (let i = 0; i < emailIds.length; i += batchSize) {
            const chunk = emailIds.slice(i, i + batchSize);
            await Promise.all(chunk.map((id: string) => docApi.moveEmail(id, folderId)));
            await sleep(1000);
        }
        return `Email(s) moved successfully to folder ${folderId}`;
    } catch (e) {
        return `Failed to move email: ${e.message}`;
    }
};

export default {
    "name": "move_email",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "emailIds": {
                "type": "array",
                "items": {
                    "type": "string"
                },
                "description": "The list of IDs of the email to move."
            },
            "folderId": {
                "type": "string",
                "description": "The ID of the destination folder."
            }
        },
        "required": ["emailIds", "folderId"],
    },
    func: main
} as unknown as ITool;
