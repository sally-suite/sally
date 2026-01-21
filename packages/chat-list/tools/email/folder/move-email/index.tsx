import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { sleep } from 'chat-list/utils';

export const main: ITool['func'] = async ({ context, ...args }) => {
    const { emailIds = [], destinationFolderId } = args as any;
    const batchSize = 5;
    try {
        for (let i = 0; i < emailIds.length; i += batchSize) {
            const chunk = emailIds.slice(i, i + batchSize);
            await Promise.all(chunk.map((id: string) => docApi.moveEmail(id, destinationFolderId)));
            await sleep(1000);
        }
        return `Email(s) moved successfully to folder ${destinationFolderId}`;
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
            "destinationFolderId": {
                "type": "string",
                "description": "The ID of the destination folder."
            }
        },
        "required": ["emailIds", "destinationFolderId"],
    },
    func: main
} as unknown as ITool;
