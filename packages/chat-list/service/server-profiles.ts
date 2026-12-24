/**
 * Mobile multi-enterprise Profile storage.
 *
 * Design constraints (read first):
 * 1. **Shared leaf module** (no variant suffix): depends only on local storage + fetch,
 *    must not import config/site or backend-scope (avoids a cycle with site.mobile.ts).
 * 2. Multi-profile / single active: only one enterprise server is active; switching requires
 *    location.reload() because SHEET_CHAT_SITE is fixed at import time.
 * 3. Tokens are stored per Profile and **mirrored** to global user-token so existing UI
 *    auth (useUserState / getToken) stays unchanged.
 */
import {
    getLocalStore,
    setLocalStore,
    USER_TOKEN,
    USER_TOKEN_EXPIRE,
} from 'chat-list/local/local';

declare const __MOBILE_API_BASE__: string;

/** Default enterprise URL injected at build time (webpack.mobile.config.js DefinePlugin) */
export const MOBILE_DEFAULT_BASE_URL: string =
    (typeof __MOBILE_API_BASE__ === 'string' && __MOBILE_API_BASE__) ||
    'http://localhost:3000';

export interface ServerProfile {
    id: string;
    label: string;
    baseUrl: string;
    /** Last login email for display/form fill only; not proof of signed-in state */
    email: string;
    createdAt: number;
    updatedAt: number;
}

const KEY_PROFILES = 'mobile-server-profiles';
const KEY_ACTIVE = 'mobile-active-profile';
const KEY_TOKEN = 'mobile-profile-token:';
const KEY_TOKEN_EXPIRE = 'mobile-profile-token-expire:';
/**
 * Which Profile owns the global user-token.
 * Set when mirrorToken writes a token; cleared when global token is cleared.
 * adoptGlobalToken uses this to reject tokens from another enterprise server.
 */
const KEY_GLOBAL_OWNER = 'mobile-global-token-owner';
/** Token TTL, aligned with enterprise local.setToken (4 days) */
const TOKEN_TTL = 60 * 60 * 24 * 4 * 1000;

/** Normalize enterprise URL: add scheme, strip trailing slashes, reject non http(s). Returns '' on failure. */
export function normalizeBaseUrl(raw: string): string {
    const input = (raw || '').trim();
    if (!input) return '';
    const withScheme = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    let url: URL;
    try {
        url = new URL(withScheme);
    } catch (e) {
        return '';
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    url.hash = '';
    let out = url.toString();
    out = out.replace(/\/+$/, '');
    return out;
}

function newId(): string {
    const c = (globalThis as any).crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function listProfiles(): ServerProfile[] {
    const rows = getLocalStore(KEY_PROFILES);
    if (!Array.isArray(rows)) return [];
    return rows.filter(
        (r: any) => r && typeof r.id === 'string' && typeof r.baseUrl === 'string'
    );
}

function saveProfiles(rows: ServerProfile[]) {
    setLocalStore(KEY_PROFILES, rows);
}

export function getProfile(id: string): ServerProfile | null {
    return listProfiles().find((p) => p.id === id) || null;
}

export function getActiveProfileId(): string {
    const active = getLocalStore(KEY_ACTIVE) || '';
    if (active && getProfile(active)) return active;
    const rows = listProfiles();
    return rows.length ? rows[0].id : '';
}

export function getActiveProfile(): ServerProfile | null {
    const id = getActiveProfileId();
    return id ? getProfile(id) : null;
}

/**
 * Active enterprise base URL — **never empty**.
 * site.mobile.ts relies on this: on Capacitor, window.location.origin is
 * capacitor://localhost and must not be used as a fallback.
 */
export function getActiveBaseUrl(): string {
    const profile = getActiveProfile();
    if (profile) return profile.baseUrl;
    return normalizeBaseUrl(MOBILE_DEFAULT_BASE_URL) || MOBILE_DEFAULT_BASE_URL;
}

/** First launch: seed an editable default enterprise entry so login is possible. */
export function ensureDefaultProfile(): ServerProfile {
    const rows = listProfiles();
    if (rows.length) {
        if (!getLocalStore(KEY_ACTIVE)) setLocalStore(KEY_ACTIVE, rows[0].id);
        return getActiveProfile() || rows[0];
    }
    const now = Date.now();
    const profile: ServerProfile = {
        id: newId(),
        label: '默认企业端',
        baseUrl: normalizeBaseUrl(MOBILE_DEFAULT_BASE_URL) || MOBILE_DEFAULT_BASE_URL,
        email: '',
        createdAt: now,
        updatedAt: now,
    };
    saveProfiles([profile]);
    setLocalStore(KEY_ACTIVE, profile.id);
    return profile;
}

export function createProfile(input: {
    label: string;
    baseUrl: string;
    email?: string;
}): ServerProfile {
    const now = Date.now();
    const profile: ServerProfile = {
        id: newId(),
        label: (input.label || '').trim() || '未命名企业端',
        baseUrl: normalizeBaseUrl(input.baseUrl),
        email: (input.email || '').trim(),
        createdAt: now,
        updatedAt: now,
    };
    if (!profile.baseUrl) throw new Error('企业地址无效，请填写 http(s) 开头的完整地址');
    const rows = listProfiles();
    if (rows.some((p) => p.baseUrl === profile.baseUrl)) {
        throw new Error('该企业地址已存在');
    }
    saveProfiles([...rows, profile]);
    return profile;
}

export function updateProfile(
    id: string,
    patch: Partial<Pick<ServerProfile, 'label' | 'baseUrl' | 'email'>>
): ServerProfile {
    const rows = listProfiles();
    const idx = rows.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error('企业端不存在');
    const next: ServerProfile = { ...rows[idx], updatedAt: Date.now() };
    if (typeof patch.label === 'string') next.label = patch.label.trim() || next.label;
    if (typeof patch.email === 'string') next.email = patch.email.trim();
    if (typeof patch.baseUrl === 'string' && patch.baseUrl) {
        const url = normalizeBaseUrl(patch.baseUrl);
        if (!url) throw new Error('企业地址无效，请填写 http(s) 开头的完整地址');
        if (rows.some((p) => p.id !== id && p.baseUrl === url)) {
            throw new Error('该企业地址已存在');
        }
        // Base URL changed — drop token for this profile
        if (url !== next.baseUrl) clearToken(id);
        next.baseUrl = url;
    }
    rows[idx] = next;
    saveProfiles(rows);
    return next;
}

/** Delete a profile; if active, fall back to the first remaining (or re-seed default). */
export function deleteProfile(id: string): ServerProfile {
    const rows = listProfiles();
    const next = rows.filter((p) => p.id !== id);
    clearToken(id);
    saveProfiles(next);
    if (!next.length) {
        localStorage.removeItem(KEY_ACTIVE);
        return ensureDefaultProfile();
    }
    if (getLocalStore(KEY_ACTIVE) === id) {
        setLocalStore(KEY_ACTIVE, next[0].id);
        return next[0];
    }
    return getActiveProfile() || next[0];
}

// ── Per-profile tokens ────────────────────────────────────────────────

export function getToken(profileId: string): string {
    if (!profileId) return '';
    return getLocalStore(`${KEY_TOKEN}${profileId}`) || '';
}

export function getTokenExpire(profileId: string): number {
    return Number(getLocalStore(`${KEY_TOKEN_EXPIRE}${profileId}`) || 0);
}

export function setToken(profileId: string, token: string, expireAt?: number): void {
    if (!profileId) return;
    const expire = expireAt || Date.now() + TOKEN_TTL;
    setLocalStore(`${KEY_TOKEN}${profileId}`, token);
    setLocalStore(`${KEY_TOKEN_EXPIRE}${profileId}`, expire);
    mirrorToken(profileId);
}

export function clearToken(profileId: string): void {
    if (!profileId) return;
    setLocalStore(`${KEY_TOKEN}${profileId}`, '');
    setLocalStore(`${KEY_TOKEN_EXPIRE}${profileId}`, '');
}

/**
 * Adopt the global user-token into a Profile when the profile has none.
 *
 * Required for mobile login via the standard page (useUserState writes only global token).
 * mirrorToken is one-way Profile → global; without adopt, refresh clears a fresh login.
 *
 * Claims only when the profile has no token. Returns whether adoption happened.
 * Call from site.mobile init (before mirrorToken) and when opening the switcher —
 * not inside mirrorToken (switchProfile order would cross-bind tokens).
 */
export function adoptGlobalToken(profileId: string): boolean {
    if (!profileId) return false;
    if (getToken(profileId)) return false;
    const token = getLocalStore(USER_TOKEN) || '';
    if (!token) return false;
    // Global token belongs to another profile — never adopt (prevents cross-server session bleed)
    const owner = getLocalStore(KEY_GLOBAL_OWNER) || '';
    if (owner && owner !== profileId) return false;
    const expire = Number(getLocalStore(USER_TOKEN_EXPIRE) || 0) || Date.now() + TOKEN_TTL;
    setLocalStore(`${KEY_TOKEN}${profileId}`, token);
    setLocalStore(`${KEY_TOKEN_EXPIRE}${profileId}`, expire);
    setLocalStore(KEY_GLOBAL_OWNER, profileId);
    return true;
}

/**
 * Mirror this profile's token into global user-token for useUserState / route guards.
 * Empty token clears global auth.
 */
export function mirrorToken(profileId: string): void {
    const token = profileId ? getToken(profileId) : '';
    const expire = profileId ? getTokenExpire(profileId) : 0;
    if (token) {
        setLocalStore(USER_TOKEN, token);
        setLocalStore(USER_TOKEN_EXPIRE, expire);
        setLocalStore(KEY_GLOBAL_OWNER, profileId);
    } else {
        setLocalStore(USER_TOKEN, '');
        setLocalStore(USER_TOKEN_EXPIRE, '');
        setLocalStore(KEY_GLOBAL_OWNER, '');
    }
}

/** Active profile token; expired tokens are cleared to avoid repeat 401s. */
export function getActiveToken(): string {
    const id = getActiveProfileId();
    if (!id) return '';
    const token = getToken(id);
    if (!token) return '';
    const expire = getTokenExpire(id);
    if (expire && expire < Date.now()) {
        clearToken(id);
        return '';
    }
    return token;
}

/**
 * Whether this profile counts as signed in.
 * Active profile also accepts global user-token when profile storage is empty this session.
 */
export function isProfileSignedIn(profileId: string): boolean {
    if (getToken(profileId)) return true;
    if (!profileId || profileId !== getActiveProfileId()) return false;
    const global = getLocalStore(USER_TOKEN) || '';
    if (!global) return false;
    const owner = getLocalStore(KEY_GLOBAL_OWNER) || '';
    if (owner && owner !== profileId) return false;
    const expire = Number(getLocalStore(USER_TOKEN_EXPIRE) || 0);
    return !expire || expire > Date.now();
}

/** Log out active profile only; other profiles keep their tokens. */
export function logoutActive(): void {
    const id = getActiveProfileId();
    if (id) clearToken(id);
    setLocalStore(USER_TOKEN, '');
    setLocalStore(USER_TOKEN_EXPIRE, '');
    setLocalStore(KEY_GLOBAL_OWNER, '');
}

/**
 * Switch profile (**does not reload**).
 * Order: cross-profile cleanup, mirror token, then set active id.
 * Caller must location.reload() or SHEET_CHAT_SITE stays on the old host.
 */
export function switchProfile(id: string): ServerProfile {
    const profile = getProfile(id);
    if (!profile) throw new Error('企业端不存在');
    // Cross-profile: drop current_project so desktop deviceId does not bleed across servers
    localStorage.removeItem('current_project');
    setLocalStore(KEY_ACTIVE, id);
    mirrorToken(id);
    return profile;
}

/**
 * Bind current_project to the active profile (site.mobile.ts init).
 * Missing profileId → claim current; mismatch → drop project to avoid wrong-server device calls.
 */
export function reconcileProjectProfile(): void {
    const active = getActiveProfileId();
    const raw = localStorage.getItem('current_project');
    if (!raw) return;
    let payload: any;
    try {
        payload = JSON.parse(raw);
    } catch (e) {
        localStorage.removeItem('current_project');
        return;
    }
    if (!payload || typeof payload !== 'object') {
        localStorage.removeItem('current_project');
        return;
    }
    if (!payload.profileId) {
        payload.profileId = active;
        localStorage.setItem('current_project', JSON.stringify(payload));
        return;
    }
    if (payload.profileId !== active) {
        localStorage.removeItem('current_project');
    }
}

// ── Connectivity and login ──────────────────────────────────────────────

function fetchWithTimeout(url: string, config: RequestInit, ms = 8000): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { ...config, signal: ctrl.signal }).finally(() =>
        clearTimeout(timer)
    );
}

/** Connectivity probe via unauthenticated /api/version (enterprise-chat auth whitelist) */
export async function probeServer(
    baseUrl: string
): Promise<{ ok: boolean; version?: string; message?: string }> {
    const url = normalizeBaseUrl(baseUrl);
    if (!url) return { ok: false, message: '地址无效' };
    try {
        const res = await fetchWithTimeout(`${url}/api/version`, { method: 'GET' }, 6000);
        if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
        const text = await res.text();
        let version = '';
        try {
            const json = JSON.parse(text);
            version = json?.data?.version || json?.version || '';
        } catch (e) {
            version = text.slice(0, 32);
        }
        return { ok: true, version };
    } catch (e: any) {
        return { ok: false, message: e?.message || '无法连接该企业端' };
    }
}

/**
 * Email/password login; stores token on the profile.
 * Prefer /api/auth/login (both /api/auth/login and /auth/login exist).
 */
export async function loginProfile(
    profileId: string,
    email: string,
    password: string
): Promise<ServerProfile> {
    const profile = getProfile(profileId);
    if (!profile) throw new Error('企业端不存在');
    const res = await fetchWithTimeout(
        `${profile.baseUrl}/api/auth/login`,
        {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: email.trim(), password }),
        },
        15000
    );
    let json: any = null;
    try {
        json = await res.json();
    } catch (e) {
        json = null;
    }
    if (!res.ok) {
        throw new Error(json?.message || json?.error || `登录失败（HTTP ${res.status}）`);
    }
    const token = typeof json?.data === 'string' ? json.data : json?.data?.token || '';
    if (!token) throw new Error(json?.message || '登录响应里没有 token');
    updateProfile(profileId, { email });
    setToken(profileId, token);
    return getProfile(profileId) as ServerProfile;
}
