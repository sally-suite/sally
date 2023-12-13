import posthog from 'posthog-js';
import { getEmailWithCache } from './sheet';

export const logEvent = async (event: string, properties = {}) => {
    const email = await getEmailWithCache();
    posthog.capture(event, {
        $set: {
            email
        },
        ...properties,
    });
};

export const init = () => {
    posthog.init('phc_wxFFiS7sNu1rV1PWewr5fe7eUp6OW3A3KpNJVvCOHB3', {
        api_host: 'https://app.posthog.com',
        autocapture: false,
        loaded: async () => {
            const email = await getEmailWithCache();
            if (email) {
                posthog.identify(email, { email });
            }
        },
        capture_pageview: false,
        capture_pageleave: false,
    });
};

export const identify = async () => {
    const email = await getEmailWithCache();
    if (email) {
        posthog.identify(email, { email });
        // posthog.people.set(info);
    }
};

export const pageView = (pageName: string) => {
    logEvent('$pageview', {
        $current_url: pageName,
        $pathname: pageName,
    });
};
