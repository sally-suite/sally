import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { IChatMessage } from 'chat-list/types/message';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { days = 7, maxResults = 100 } = args as any;
    try {
        const result = await docApi.getRecentEmailHistory(days, maxResults);
        return JSON.stringify(result);
    } catch (e) {
        return `Failed to get email history: ${e.message}`;
    }
};

export default {
    "name": "get_recent_email_history",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "days": {
                "type": "number",
                "description": "Number of days to look back for emails. Default is 7."
            },
            "maxResults": {
                "type": "number",
                "description": "Maximum number of emails to retrieve. Default is 100."
            }
        },
        "required": [],
    },
    func: main
} as unknown as ITool;
