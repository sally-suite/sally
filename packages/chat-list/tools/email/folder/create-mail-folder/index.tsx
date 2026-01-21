import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';

export const main: ITool['func'] = async ({ context, ...args }) => {
    const { displayName } = args as any;
    try {
        const folder = await docApi.createMailFolder(displayName);
        return `Folder created successfully: ${JSON.stringify(folder)}`;
    } catch (e) {
        return `Failed to create folder: ${e.message}`;
    }
};

export default {
    "name": "create_mail_folder",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "displayName": {
                "type": "string",
                "description": "The display name of the new folder."
            }
        },
        "required": ["displayName"],
    },
    func: main
} as unknown as ITool;
