import { ITool } from 'chat-list/types/plugin';
import getEvents from './get-events';
import createEvent from './create-event';
import updateEvent from './update-event';
import deleteEvent from './delete-event';

export const tools: ITool[] = [
    getEvents,
    createEvent,
    updateEvent,
    deleteEvent
];

export default tools;
