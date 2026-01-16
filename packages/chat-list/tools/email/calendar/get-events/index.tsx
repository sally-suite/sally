import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { startDateTime, endDateTime } = args as any;
    try {
        const result = await docApi.getCalendarEvents(startDateTime, endDateTime);
        return JSON.stringify(result);
    } catch (e) {
        return `Failed to get calendar events: ${e.message}`;
    }
};

export default {
    "name": "get_calendar_events",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "startDateTime": {
                "type": "string",
                "description": "The start date and time of the event range. ISO 8601 format."
            },
            "endDateTime": {
                "type": "string",
                "description": "The end date and time of the event range. ISO 8601 format."
            }
        },
        "required": [],
    },
    func: main
} as unknown as ITool;
