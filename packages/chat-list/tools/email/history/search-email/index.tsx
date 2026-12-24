import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { keyword, maxResults = 100 } = args as any;

    if (!keyword) {
        return 'Error: keyword parameter is required for searching emails.';
    }

    try {
        const result = await docApi.searchEmail(keyword, maxResults);
        return JSON.stringify(result);
    } catch (e) {
        return `Failed to search emails: ${e.message}`;
    }
};

export default {
    "name": "search_email",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "keyword": {
                "type": "string",
                "description": "The keyword to search for in emails (searches in subject, body, sender, and recipients)."
            },
            "maxResults": {
                "type": "number",
                "description": "Maximum number of emails to return. Default is 100."
            }
        },
        "required": ["keyword"],
    },
    func: main
} as unknown as ITool;
