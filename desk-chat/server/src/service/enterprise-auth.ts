import {
    upsertEnterpriseSource,
    getDefaultEnterpriseSource,
    clearDefaultEnterpriseSource,
    setSourceStatus,
    listActiveEnterpriseSources,
} from './sources';

/**
 * Enterprise desktop mode: the local desk server owns the enterprise
 * sessions (mirroring how the Sally online-activation token is owned
 * server-side). Since the source registry (model_sources table) landed,
 * each connected enterprise server is one source row; the functions below
 * keep the pre-registry names and act on the "default" source (most
 * recently connected) so existing call sites keep working.
 * @module service/enterprise-auth
 */

export interface EnterpriseSession {
    url: string;
    token: string;
    email: string;
    savedAt: number;
}

export interface VerifiedEnterpriseIdentity {
    email: string;
    version: string;
    expiry?: unknown;
    sourceId?: string;
}

// Cache verification results to avoid a network round-trip per request
let verificationCache: { email: string | null; token: string; expiresAt: number } | null = null;
const CACHE_TTL = 60 * 1000; // 1 minute

export async function saveEnterpriseSession(session: EnterpriseSession): Promise<void> {
    await upsertEnterpriseSource({ url: session.url, email: session.email, token: session.token });
}

export async function getEnterpriseSession(): Promise<EnterpriseSession | null> {
    const src = await getDefaultEnterpriseSource();
    if (!src) return null;
    return { url: src.baseUrl, token: src.credential, email: src.email, savedAt: src.savedAt ?? 0 };
}

export async function clearEnterpriseSession(): Promise<void> {
    await clearDefaultEnterpriseSource();
    verificationCache = null;
}

async function verifyEnterpriseSource(src: {
    id: string;
    baseUrl: string;
    credential: string;
}): Promise<VerifiedEnterpriseIdentity | null> {
    if (!src.credential || !src.baseUrl) return null;

    const now = Date.now();
    if (verificationCache && verificationCache.token === src.credential && now < verificationCache.expiresAt) {
        return verificationCache.email
            ? { email: verificationCache.email, version: 'enterprise', sourceId: src.id }
            : null;
    }

    try {
        const resp = await fetch(`${src.baseUrl.replace(/\/+$/, '')}/api/user/check_state`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${src.credential}` },
            body: JSON.stringify({}),
            signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) {
            verificationCache = { email: null, token: src.credential, expiresAt: now + CACHE_TTL };
            setSourceStatus(src.id, 'error');
            return null;
        }
        const json: any = await resp.json();
        const email = json?.data?.email || '';
        if (json?.code !== 0 || !email) {
            verificationCache = { email: null, token: src.credential, expiresAt: now + CACHE_TTL };
            setSourceStatus(src.id, 'error');
            return null;
        }
        verificationCache = { email, token: src.credential, expiresAt: now + CACHE_TTL };
        return { email, version: 'enterprise', expiry: json.data.exp, sourceId: src.id };
    } catch {
        // Network errors: don't poison the cache with a negative result for long
        return null;
    }
}

/**
 * Validate the default enterprise source against its server
 * (POST /api/user/check_state with the stored JWT). Returns the verified
 * user identity, or null when the source is missing/invalid/expired.
 */
export async function verifyEnterpriseSession(): Promise<VerifiedEnterpriseIdentity | null> {
    const src = await getDefaultEnterpriseSource();
    if (!src) return null;
    return verifyEnterpriseSource(src);
}

/**
 * Validate one enterprise source by id (used by the sources management API).
 */
export async function verifySourceById(id: string): Promise<VerifiedEnterpriseIdentity | null> {
    const sources = await listActiveEnterpriseSources();
    const src = sources.find((s) => s.id === id);
    if (!src) return null;
    return verifyEnterpriseSource(src);
}

/**
 * Validate every active enterprise source and return the first verified
 * identity. Used by the auth plugin so a request is accepted when any
 * connected enterprise source is valid.
 */
export async function verifyAnyEnterpriseSource(): Promise<VerifiedEnterpriseIdentity | null> {
    const sources = await listActiveEnterpriseSources();
    for (const src of sources) {
        const verified = await verifyEnterpriseSource(src);
        if (verified) return verified;
    }
    return null;
}
