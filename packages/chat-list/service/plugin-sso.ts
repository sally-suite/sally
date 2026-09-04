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

const SSO_SECRET_KEY = 'SALLY_PLUGIN_SSO_SECRET';
const SSO_USER_URL_PARAM = 'sallySsoUser';

/** Secret injected into index.html at plugin package time ({PLUGIN_SSO_SECRET}). */
const getSecret = (): string => (window as any)?.[SSO_SECRET_KEY] || '';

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

/** HMAC-SHA256 hex signature via Web Crypto. */
const hmacSign = async (message: string, secret: string): Promise<string> => {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
    return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

/**
 * Silent login/registration with the plugin-provided identity.
 * Returns the JWT on success, or null when there is no plugin user info /
 * no secret configured (caller then falls back to the normal login flow).
 * Throws on server-side rejection.
 */
export const pluginSsoLogin = async (): Promise<string | null> => {
    const secret = getSecret();
    const pluginUser = await getPluginUserInfo();
    if (!secret || !pluginUser) {
        return null;
    }
    const email = (pluginUser.email || pluginUser.id || '').toLowerCase().trim();
    if (!email) {
        return null;
    }
    const timestamp = Date.now();
    const sign = await hmacSign(`${email}|${timestamp}`, secret);
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/plugin-sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email,
            name: pluginUser.name,
            timestamp,
            sign,
        }),
    });
    const result = await response.json();
    if (result.code === 0 && result.data?.token) {
        return result.data.token;
    }
    throw new Error(result.message || 'Plugin SSO failed');
};
