import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { CalendarEvent } from 'chat-list/types/api/email';

export const main: ITool['func'] = async ({ message, context, ...args }) => {
    const { eventId, updates } = args as { eventId: string, updates: Partial<CalendarEvent> };
    try {
        const result = await docApi.updateCalendarEvent(eventId, updates);
        return JSON.stringify(result);
    } catch (e) {
        return `Failed to update calendar event: ${e.message}`;
    }
};

export default {
    "name": "update_calendar_event",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "eventId": {
                "type": "string",
                "description": "The ID of the event to update."
            },
            "updates": {
                "type": "object",
                "description": "The fields to update.",
                "properties": {
                    "subject": { "type": "string" },
                    "body": { "type": "string" },
                    "start": {
                        "type": "object",
                        "properties": {
                            "dateTime": { "type": "string" },
                            "timeZone": { "type": "string" }
                        }
                    },
                    "end": {
                        "type": "object",
                        "properties": {
                            "dateTime": { "type": "string" },
                            "timeZone": { "type": "string" }
                        }
                    },
                    "location": { "type": "string" },
                    "isAllDay": { "type": "boolean" },
                    "attendees": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "emailAddress": {
                                    "type": "object",
                                    "properties": {
                                        "address": { "type": "string" },
                                        "name": { "type": "string" }
                                    },
                                    "required": ["address"]
                                },
                                "type": { "type": "string", "enum": ["required", "optional", "resource"] }
                            },
                            "required": ["emailAddress"]
                        }
                    }
                }
            }
        },
        "required": ["eventId", "updates"],
    },
    func: main
} as unknown as ITool;
