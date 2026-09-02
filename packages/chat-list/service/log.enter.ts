// import { platform } from 'chat-list/utils';

// const PLATFORM = platform();

type EventType = 'exception' | 'action' | '$pageview';
// logEvent('exception', {
//     'agent': plugin.action,
//     'message': e.message,
//   })'
type EventProperty = {
    message?: string;
    [x: string]: string;
};

export const logEvent = async (event: EventType, properties: EventProperty = { message: '' }) => {

};

export const init = () => {

};

export const identify = async () => {

};

export const pageView = (pageName: string) => {

};
