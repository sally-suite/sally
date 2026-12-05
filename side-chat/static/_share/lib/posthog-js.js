// posthog-mock.js
const posthog = {
  capture: (event, properties) => {
    // console.log(`Captured event: ${event}`, properties);
  },
  init: (apiKey, options) => {
    // console.log(`PostHog initialized with API Key: ${apiKey}`, options);
    if (options.loaded) {
      options.loaded();
    }
  },
  identify: (email, properties) => {
    // console.log(`Identified user: ${email}`, properties);
  },
};

// Mock getEmailWithCache function
const getEmailWithCache = async () => {
  return 'test@example.com';
};

// Mock platform function
const platform = () => 'web';

export default posthog;
