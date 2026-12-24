import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const SALLY_SITE = 'https://www.sally.bot';
const TOKEN_FILE = path.join(os.homedir(), '.Sally', 'token');
const USER_STATE_FILE = path.join(os.homedir(), '.Sally', 'user-state.json');

// In-memory cache to avoid frequent file I/O
let tokenCache: { token: string; expiresAt: number } | null = null;
let userStateCache: { data: any; expiresAt: number } | null = null;
const CACHE_TTL = 60 * 1000; // 1 minute

/**
 * Save the online token to ~/.Sally/token and update cache
 */
export async function saveToken(token: string): Promise<void> {
    await fs.mkdir(path.dirname(TOKEN_FILE), { recursive: true });
    await fs.writeFile(TOKEN_FILE, token, 'utf-8');
    tokenCache = { token, expiresAt: Date.now() + CACHE_TTL };
}

/**
 * Read the online token from cache or ~/.Sally/token.
 * Returns null if no token exists.
 */
export async function getToken(): Promise<string | null> {
    if (tokenCache && Date.now() < tokenCache.expiresAt) {
        return tokenCache.token;
    }
    try {
        const token = await fs.readFile(TOKEN_FILE, 'utf-8');
        tokenCache = { token: token.trim(), expiresAt: Date.now() + CACHE_TTL };
        return tokenCache.token;
    } catch {
        return null;
    }
}

/**
 * Delete the online token (for sign-out / deactivation)
 */
export async function clearToken(): Promise<void> {
    tokenCache = null;
    userStateCache = null;
    try {
        await fs.unlink(TOKEN_FILE);
    } catch { /* ignore */ }
    try {
        await fs.unlink(USER_STATE_FILE);
    } catch { /* ignore */ }
}

/**
 * Cache the user state returned from the online server
 */
export async function saveUserState(data: any): Promise<void> {
    await fs.mkdir(path.dirname(USER_STATE_FILE), { recursive: true });
    await fs.writeFile(USER_STATE_FILE, JSON.stringify(data), 'utf-8');
    userStateCache = { data, expiresAt: Date.now() + CACHE_TTL };
}

/**
 * Read cached user state
 */
export async function getCachedUserState(): Promise<any | null> {
    if (userStateCache && Date.now() < userStateCache.expiresAt) {
        return userStateCache.data;
    }
    try {
        const raw = await fs.readFile(USER_STATE_FILE, 'utf-8');
        const data = JSON.parse(raw);
        userStateCache = { data, expiresAt: Date.now() + CACHE_TTL };
        return data;
    } catch {
        return null;
    }
}

/**
 * Check if an online user state has expired based on its `exp` field.
 * Handles both ms and (legacy) seconds timestamps. Returns false when no exp.
 */
export function isUserStateExpired(data: any): boolean {
    if (!data) return false;
    let exp = Number(data.exp);
    if (!exp || isNaN(exp)) return false;
    if (exp < 1e12) {
        exp = exp * 1000; // seconds → ms
    }
    return Date.now() > exp;
}

/**
 * Check if an online token exists (fast check, uses cache)
 */
export async function hasToken(): Promise<boolean> {
    const token = await getToken();
    return token !== null && token.length > 0;
}

import axios from 'axios';

interface SallyResponse {
    code: number;
    data: any;
    message?: string;
}

/** Build headers for Sally requests */
async function buildSallyHeaders(options: {
    headers?: Record<string, string>;
    version?: string;
    noAuth?: boolean;
} = {}): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...options.headers,
    };
    if (!options.noAuth) {
        const token = await getToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
    }
    if (options.version) {
        headers['version'] = options.version;
    }
    return headers;
}

/**
 * Proxy a JSON request to the Sally online site with the stored token.
 * Returns parsed JSON body using the expected { code, data, message } format.
 */
export async function proxyToSally(
    path: string,
    options: {
        method?: string;
        body?: any;
        headers?: Record<string, string>;
        version?: string;
        /** Set to true to skip sending Authorization header (e.g. for login) */
        noAuth?: boolean;
        /** Request timeout in ms (default: 120000 = 2 minutes) */
        timeout?: number;
    } = {}
): Promise<SallyResponse> {
    const headers = await buildSallyHeaders(options);
    const url = `${SALLY_SITE}${path}`;
    const method = (options.method || 'POST').toLowerCase() as 'post' | 'get' | 'put' | 'delete';

    const response = await axios({
        method,
        url,
        headers,
        data: options.body,
        timeout: options.timeout ?? 120000,
    });

    return response.data as SallyResponse;
}

/**
 * Proxy a streaming request to the Sally online site.
 * Returns the raw Response object with a ReadableStream body.
 * Use this for /api/chat_proxy with stream: true.
 */
export async function proxyToSallyStream(
    path: string,
    options: {
        body?: any;
        headers?: Record<string, string>;
        version?: string;
    } = {}
): Promise<Response> {
    const headers = await buildSallyHeaders(options);
    const url = `${SALLY_SITE}${path}`;

    const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(options.body || {}),
    });

    return response;
}
