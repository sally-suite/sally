import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';

export const main: ITool['func'] = async () => {
    try {
        const folders = await docApi.getMailFolders();
        return `Mail folders: ${JSON.stringify(folders)}`;
    } catch (e) {
        return `Failed to get mail folders: ${e.message}`;
    }
};

export default {
    "name": "get_mail_folders",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {},
        "required": [],
    },
    func: main
} as unknown as ITool;
