import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { eventId } = args as any;
    try {
        await docApi.deleteCalendarEvent(eventId);
        return "Event deleted successfully.";
    } catch (e) {
        return `Failed to delete calendar event: ${e.message}`;
    }
};

export default {
    "name": "delete_calendar_event",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "eventId": {
                "type": "string",
                "description": "The ID of the event to delete."
            }
        },
        "required": ["eventId"],
    },
    func: main
} as unknown as ITool;
