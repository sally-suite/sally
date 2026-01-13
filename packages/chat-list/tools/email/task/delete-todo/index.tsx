import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { IChatMessage } from 'chat-list/types/message';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { taskId } = args as any;
    try {
        await docApi.deleteTodoTask(taskId);
        return `Task deleted successfully.`;
    } catch (e) {
        return `Failed to delete task: ${e.message}`;
    }
};

export default {
    "name": "delete_todo_task",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "taskId": {
                "type": "string",
                "description": "The ID of the task to delete."
            }
        },
        "required": ["taskId"],
    },
    func: main
} as unknown as ITool;
