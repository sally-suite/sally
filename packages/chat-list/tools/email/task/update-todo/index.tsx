import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { IChatMessage } from 'chat-list/types/message';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { taskId, title, body, dueDateTime, status, importance } = args as any;
    try {
        const updates: any = {};
        if (title) updates.title = title;
        if (body) updates.body = body;
        if (dueDateTime) updates.dueDateTime = dueDateTime;
        if (status) updates.status = status;
        if (importance) updates.importance = importance;

        const result = await docApi.updateTodoTask(taskId, updates);
        return `Task updated successfully: ${JSON.stringify(result)}`;
    } catch (e) {
        return `Failed to update task: ${e.message}`;
    }
};

export default {
    "name": "update_todo_task",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "taskId": {
                "type": "string",
                "description": "The ID of the task to update."
            },
            "title": {
                "type": "string",
                "description": "The new title of the task."
            },
            "body": {
                "type": "string",
                "description": "The new body/content of the task."
            },
            "dueDateTime": {
                "type": "string",
                "description": "The new due date and time of the task (ISO 8601 format)."
            },
            "status": {
                "type": "string",
                "enum": ["notStarted", "inProgress", "completed", "waitingOnOthers", "deferred"],
                "description": "The new status of the task."
            },
            "importance": {
                "type": "string",
                "enum": ["low", "normal", "high"],
                "description": "The new importance of the task."
            }
        },
        "required": ["taskId"],
    },
    func: main
} as unknown as ITool;
