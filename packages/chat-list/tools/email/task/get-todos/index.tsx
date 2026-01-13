import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { IChatMessage } from 'chat-list/types/message';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { maxResults = 10 } = args as any;
    try {
        const result = await docApi.getTodoTasks(maxResults);
        return JSON.stringify(result);
    } catch (e) {
        return `Failed to get tasks: ${e.message}`;
    }
};

export default {
    "name": "get_todo_tasks",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "maxResults": {
                "type": "number",
                "description": "Maximum number of tasks to retrieve. Default is 10."
            }
        },
        "required": [],
    },
    func: main
} as unknown as ITool;
