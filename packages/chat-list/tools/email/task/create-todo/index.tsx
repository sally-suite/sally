import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { IChatMessage } from 'chat-list/types/message';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { title, body, dueDateTime, importance, reminderDateTime } = args as any;
    try {
        const task = { title, body, dueDateTime, importance, reminderDateTime };
        const result = await docApi.createTodoTask(task);
        return `Task created successfully: ${JSON.stringify(result)}`;
    } catch (e) {
        return `Failed to create task: ${e.message}`;
    }
};

export default {
    "name": "create_todo_task",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "The title of the task."
            },
            "body": {
                "type": "string",
                "description": "The body/content of the task."
            },
            "dueDateTime": {
                "type": "string",
                "description": "The due date and time of the task (ISO 8601 format)."
            },
            "importance": {
                "type": "string",
                "enum": ["low", "normal", "high"],
                "description": "The importance of the task."
            },
            "reminderDateTime": {
                "type": "string",
                "description": "The reminder date and time (ISO 8601 format)."
            }
        },
        "required": ["title"],
    },
    func: main
} as unknown as ITool;
