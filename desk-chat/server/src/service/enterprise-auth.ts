import fs from 'fs/promises';
import path from 'path';
import os from 'os';

/**
 * Enterprise desktop mode: the local desk server owns the enterprise session
 * (mirroring how the Sally online-activation token is owned server-side).
 * The session is a `{ url, token, email }` triple persisted under ~/.Sally.
 */

const SESSION_FILE = path.join(os.homedir(), '.Sally', 'enterprise-session.json');

// In-memory caches to avoid frequent file I/O / network verification
let sessionCache: { data: EnterpriseSession | null; expiresAt: number } | null = null;
let verificationCache: { email: string | null; token: string; expiresAt: number } | null = null;
const CACHE_TTL = 60 * 1000; // 1 minute

export interface EnterpriseSession {
    url: string;
    token: string;
    email: string;
    savedAt: number;
}

export async function saveEnterpriseSession(session: EnterpriseSession): Promise<void> {
    await fs.mkdir(path.dirname(SESSION_FILE), { recursive: true });
    await fs.writeFile(SESSION_FILE, JSON.stringify(session), 'utf-8');
    sessionCache = { data: session, expiresAt: Date.now() + CACHE_TTL };
    verificationCache = null;
}

export async function getEnterpriseSession(): Promise<EnterpriseSession | null> {
    if (sessionCache && Date.now() < sessionCache.expiresAt) {
        return sessionCache.data;
    }
    try {
        const raw = await fs.readFile(SESSION_FILE, 'utf-8');
        const data = JSON.parse(raw) as EnterpriseSession;
        sessionCache = { data, expiresAt: Date.now() + CACHE_TTL };
        return data;
    } catch {
        sessionCache = { data: null, expiresAt: Date.now() + CACHE_TTL };
        return null;
    }
}

export async function clearEnterpriseSession(): Promise<void> {
    sessionCache = { data: null, expiresAt: Date.now() + CACHE_TTL };
    verificationCache = null;
    try {
        await fs.unlink(SESSION_FILE);
    } catch { /* ignore */ }
}

/**
 * Validate the stored enterprise session against the enterprise server
 * (POST /api/user/check_state with the stored JWT). Returns the verified
 * user identity, or null when the session is missing/invalid/expired.
 */
export async function verifyEnterpriseSession(): Promise<{ email: string; version: string; expiry?: unknown } | null> {
    const session = await getEnterpriseSession();
    if (!session || !session.token || !session.url) return null;

    const now = Date.now();
    if (verificationCache && verificationCache.token === session.token && now < verificationCache.expiresAt) {
        return verificationCache.email
            ? { email: verificationCache.email, version: 'enterprise' }
            : null;
    }

    try {
        const resp = await fetch(`${session.url.replace(/\/+$/, '')}/api/user/check_state`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
            body: JSON.stringify({}),
            signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) {
            verificationCache = { email: null, token: session.token, expiresAt: now + CACHE_TTL };
            return null;
        }
        const json: any = await resp.json();
        const email = json?.data?.email || '';
        if (json?.code !== 0 || !email) {
            verificationCache = { email: null, token: session.token, expiresAt: now + CACHE_TTL };
            return null;
        }
        verificationCache = { email, token: session.token, expiresAt: now + CACHE_TTL };
        return { email, version: 'enterprise', expiry: json.data.exp };
    } catch {
        // Network errors: don't poison the cache with a negative result for long
        return null;
    }
}