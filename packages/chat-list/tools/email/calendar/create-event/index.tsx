import { ITool } from 'chat-list/types/plugin';
import description from './description.md';
import docApi from '@api/email';
import { CalendarEvent } from 'chat-list/types/api/email';

export const main: ITool['func'] = async (args) => {
    const { subject, body, start, end, location, isAllDay, attendees, isOnlineMeeting, onlineMeetingProvider, transactionId } = args as unknown as CalendarEvent;
    const event: CalendarEvent = {
        subject,
        body,
        start,
        end,
        location,
        isAllDay,
        attendees,
        isOnlineMeeting,
        onlineMeetingProvider,
        transactionId
    };
    try {
        const result = await docApi.createCalendarEvent(event);
        return JSON.stringify(result);
    } catch (e) {
        return `Failed to create calendar event: ${e.message}`;
    }
};

export default {
    "name": "create_calendar_event",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "subject": {
                "type": "string",
                "description": "The subject or title of the event."
            },
            "body": {
                "type": "object",
                "description": "The body of the event.",
                "properties": {
                    "contentType": {
                        "type": "string",
                        "description": "The value must is HTML",
                        "enum": ["HTML", "Text"]
                    },
                    "content": {
                        "type": "string",
                        "description": "The content of the event"
                    }
                },
                "required": ["content"]
            },
            "start": {
                "type": "object",
                "properties": {
                    "dateTime": { "type": "string", "description": "Start date and time in ISO 8601 format." },
                    "timeZone": { "type": "string", "description": "Time zone of the start time (e.g. 'UTC', 'Pacific Standard Time')." }
                },
                "required": ["dateTime"]
            },
            "end": {
                "type": "object",
                "properties": {
                    "dateTime": { "type": "string", "description": "End date and time in ISO 8601 format." },
                    "timeZone": { "type": "string", "description": "Time zone of the end time." }
                },
                "required": ["dateTime"]
            },
            "location": {
                "type": "object",
                "description": "Location of the event.",
                "properties": {
                    "displayName": {
                        "type": "string",
                        "description": "The name of the location."
                    },
                    "locationType": {
                        "type": "string",
                        "description": "The type of the location."
                    }
                },
                "required": ["displayName"]
            },
            "isAllDay": {
                "type": "boolean",
                "description": "True if the event is an all-day event."
            },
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
            },
            "isOnlineMeeting": {
                "type": "boolean",
                "description": "True if the event is an online meeting."
            },
            "onlineMeetingProvider": {
                "type": "string",
                "enum": ["teamsForBusiness", "skypeForBusiness", "skypeForConsumer"],
                "description": "The online meeting provider."
            },
            "transactionId": {
                "type": "string",
                "description": "A unique identifier for the transaction."
            }
        },
        "required": ["subject", "start", "end"],
    },
    func: main
} as unknown as ITool;
