import { SHEET_CHAT_SITE } from "chat-list/config/site";
import { getLocalStore } from "chat-list/local/local";

/**
 * OnlyOffice plugin SSO (enterprise build only).
 *
 * The host editor passes the logged-in user info to the plugin
 * (`Asc.plugin.init` args.user, see only-chat/src/doc-chat/index.tsx), which
 * stores it as `user-info` in localStorage / passes it to the panel via URL.
 * This service exchanges that identity for a normal JWT through
 * POST /auth/plugin-sso, so the standard auth flow (token + checkUser)
 * keeps working unchanged.
 */

const SSO_USER_URL_PARAM = 'sallySsoUser';

/** Read the plugin-provided user ({ id, name, ... }): URL param first, then localStorage. */
export const getPluginUserInfo = async (): Promise<{ id?: string; email?: string; name?: string } | null> => {
    try {
        const url = new URL(window.location.href);
        const fromUrl = url.searchParams.get(SSO_USER_URL_PARAM);
        if (fromUrl) {
            const parsed = JSON.parse(decodeURIComponent(fromUrl));
            if (parsed && (parsed.id || parsed.email)) {
                return parsed;
            }
        }
    } catch (e) {
        // ignore malformed URL param, fall back to localStorage
    }
    try {
        const stored = await getLocalStore('user-info');
        if (stored && (stored.id || stored.email)) {
            return stored;
        }
    } catch (e) {
        // ignore
    }
    return null;
};

/**
 * Silent login/registration with the plugin-provided identity.
 * Returns the JWT on success, or null when there is no plugin user info
 * (caller then falls back to the normal login flow).
 * Throws on server-side rejection.
 */
export const pluginSsoLogin = async (): Promise<string | null> => {
    const pluginUser = await getPluginUserInfo();
    if (!pluginUser) {
        return null;
    }
    const email = (pluginUser.email || pluginUser.id || '').toLowerCase().trim();
    if (!email) {
        return null;
    }
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/plugin-sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email,
            name: pluginUser.name,
        }),
    });
    const result = await response.json();
    if (result.code === 0 && result.data?.token) {
        return result.data.token;
    }
    throw new Error(result.message || 'Plugin SSO failed');
};
