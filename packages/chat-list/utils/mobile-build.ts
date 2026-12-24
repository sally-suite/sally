declare const __MOBILE_API_BASE__: string | undefined;

/** True when bundled with webpack.mobile*.config.js (Capacitor / mobile app). */
export const IS_MOBILE_BUILD = typeof __MOBILE_API_BASE__ !== 'undefined';