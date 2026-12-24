type EventType = 'exception' | 'action' | '$pageview';
// logEvent('exception', {
//     'agent': plugin.action,
//     'message': e.message,
//   })'
type EventProperty = {
    message?: string;
    [x: string]: string;
};

// Telemetry is disabled in the open-source build: all log functions are no-op
// and nothing is sent to any third-party analytics service.
export const logEvent = async (event: EventType, properties: EventProperty = { message: '' }) => {
    void event;
    void properties;
};

export const init = () => {
    // no-op
};

export const identify = async () => {
    // no-op
};

export const pageView = (pageName: string) => {
    void pageName;
};
