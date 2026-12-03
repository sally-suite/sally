/**
 * Mobile site config (`.mobile` variant from webpack.mobile*.config.js).
 *
 * Unlike site.enter.ts (window.SERVER_URL from same-origin deploy), the Capacitor
 * WebView origin is capacitor://localhost with no same-origin backend, so URLs
 * must come from the active enterprise Profile.
 *
 * These constants are evaluated at import time — profile switch requires
 * location.reload() so the values point at the new server. Do not change the
 * active profile without a full reload.
 */
import {
    adoptGlobalToken,
    ensureDefaultProfile,
    getActiveBaseUrl,
    getActiveProfileId,
    mirrorToken,
    reconcileProjectProfile,
} from 'chat-list/service/server-profiles';

// Fixed init order: default Profile → adopt login-page global token → mirror to global
// → reconcile current_project, then read SHEET_CHAT_SITE.
ensureDefaultProfile();
// Login page writes global user-token only; without adopt, refresh looks logged out.
// Must run before mirrorToken (mirror overwrites global from Profile keys).
// Do not move inside mirrorToken: switchProfile activates first, then mirrors;
// inline adopt would assign the previous enterprise token to the new profile.
adoptGlobalToken(getActiveProfileId());
mirrorToken(getActiveProfileId());
reconcileProjectProfile();

const SERVER_URL = getActiveBaseUrl();

export const SHEET_CHAT_SITE = SERVER_URL;

export const MCP_GATEWAY_URL = `${SERVER_URL}/api/mcp-gateway`;

export const SHEET_CHAT_API_KEY = '';

export const SHOW_PRIVATE_STATE = false;

export const PYODIDE_URL = `${SERVER_URL}/lib/pyodide/pyodide.js`;
export const FONT_URL = SERVER_URL || '';
export const OFFICIAL_URL = SERVER_URL || 'https://www.sally.bot';