/**
 * 移动端「多企业端」Profile 存储层。
 *
 * 设计约束（务必先读）：
 * 1. 本文件是**无变体后缀的共享 leaf 模块**：只依赖 local 存储 + 原生 fetch，
 *    不 import config/site、不 import backend-scope，避免和 site.mobile.ts 形成
 *    循环依赖（site.mobile.ts 反过来要 import 本文件）。
 * 2. 语义是「多 Profile / 单激活」：任意时刻只有一个激活企业端，
 *    切换必须走 location.reload()，因为 SHEET_CHAT_SITE 是 import 期常量。
 * 3. token 按 Profile 隔离存储，同时**镜像**到全局 user-token，
 *    这样现有 UI 的登录态判定（useUserState / getToken）完全不用改。
 */
import {
    getLocalStore,
    setLocalStore,
    USER_TOKEN,
    USER_TOKEN_EXPIRE,
} from 'chat-list/local/local';

declare const __MOBILE_API_BASE__: string;

/** 构建期注入的默认企业地址（webpack.mobile.config.js DefinePlugin） */
export const MOBILE_DEFAULT_BASE_URL: string =
    (typeof __MOBILE_API_BASE__ === 'string' && __MOBILE_API_BASE__) ||
    'http://localhost:3000';

export interface ServerProfile {
    id: string;
    label: string;
    baseUrl: string;
    /** 该 Profile 最后登录邮箱，仅作展示与表单回填；不代表已登录 */
    email: string;
    createdAt: number;
    updatedAt: number;
}

const KEY_PROFILES = 'mobile-server-profiles';
const KEY_ACTIVE = 'mobile-active-profile';
const KEY_TOKEN = 'mobile-profile-token:';
const KEY_TOKEN_EXPIRE = 'mobile-profile-token-expire:';
/**
 * 全局 user-token 当前「属于哪个 Profile」。
 * 只有 mirrorToken 写入全局 token 时才会赋值，清空全局 token 时一并清空。
 * adoptGlobalToken 靠它判断全局残留是不是别的企业端的 token，防止跨企业串号。
 */
const KEY_GLOBAL_OWNER = 'mobile-global-token-owner';
/** token 有效期，与企业端 local.setToken 保持一致（4 天） */
const TOKEN_TTL = 60 * 60 * 24 * 4 * 1000;

/** 归一化用户输入的企业地址：补协议、去尾斜杠、拒绝非 http(s)。失败返回 ''。 */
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
 * 激活企业端的绝对地址，**永不为空串**。
 * site.mobile.ts 依赖这一点：Capacitor 下 window.location.origin 是
 * capacitor://localhost，一旦被当兜底就会打出无效请求。
 */
export function getActiveBaseUrl(): string {
    const profile = getActiveProfile();
    if (profile) return profile.baseUrl;
    return normalizeBaseUrl(MOBILE_DEFAULT_BASE_URL) || MOBILE_DEFAULT_BASE_URL;
}

/** 首次进入：预置一个可编辑的默认企业地址，保证有东西可登录。 */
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
        // 地址变了，旧 token 不再属于这个企业端
        if (url !== next.baseUrl) clearToken(id);
        next.baseUrl = url;
    }
    rows[idx] = next;
    saveProfiles(rows);
    return next;
}

/** 删除 Profile；若删的是激活项，自动落到剩余第一个（或重新预置默认）。 */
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

// ── token 按 Profile 隔离 ────────────────────────────────────────────────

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
 * 反向认领：把全局 user-token 收编到指定 Profile 名下。
 *
 * 必须存在，否则移动端「从登录页登录」等于白做：标准登录页（useUserState 那条链路）
 * 只写全局 user-token、完全不感知 Profile，而 mirrorToken 只做了「Profile → 全局」
 * 单向镜像 —— 刷新一次就会把刚拿到的 token 当未登录清空。
 *
 * 只在 Profile 名下没有 token 时才认领：一旦有值就以 Profile 为准，
 * 避免把别的企业的残留 token 误绑进来。返回是否发生了认领。
 * 调用点限定两处：site.mobile 初始化（在 mirrorToken 之前）与切换器展开时；
 * 不要塞进 mirrorToken —— switchProfile 先改激活态再 mirror，内置收编会串号。
 */
export function adoptGlobalToken(profileId: string): boolean {
    if (!profileId) return false;
    if (getToken(profileId)) return false;
    const token = getLocalStore(USER_TOKEN) || '';
    if (!token) return false;
    // 全局 token 明确属于别的企业端（上一次 mirrorToken 写下的归属）→ 绝不认领，
    // 否则 A 服的登录态会被原样搬到 B 服名下，形成跨企业串号。
    const owner = getLocalStore(KEY_GLOBAL_OWNER) || '';
    if (owner && owner !== profileId) return false;
    const expire = Number(getLocalStore(USER_TOKEN_EXPIRE) || 0) || Date.now() + TOKEN_TTL;
    setLocalStore(`${KEY_TOKEN}${profileId}`, token);
    setLocalStore(`${KEY_TOKEN_EXPIRE}${profileId}`, expire);
    setLocalStore(KEY_GLOBAL_OWNER, profileId);
    return true;
}

/**
 * 把该 Profile 的 token 镜像进全局 user-token。
 * 现有登录态判定（useUserState、路由守卫）读的是全局 key，
 * 镜像后无需改动任何 UI 代码。传空即清空全局登录态。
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

/** 激活 Profile 的 token；过期即视为未登录（同时清掉，避免反复 401）。 */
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
 * 该 Profile 是否算「已登录」。
 * 激活项要额外认全局 user-token：标准登录页只写那里，本次会话内不刷新时
 * Profile 名下还是空的（adoptGlobalToken 只在 mirrorToken / 打开面板时收编）。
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

/**
 * 登出：只删本 Profile 的 token，其他企业端的登录态不受影响。
 */
export function logoutActive(): void {
    const id = getActiveProfileId();
    if (id) clearToken(id);
    setLocalStore(USER_TOKEN, '');
    setLocalStore(USER_TOKEN_EXPIRE, '');
    setLocalStore(KEY_GLOBAL_OWNER, '');
}

/**
 * 切换到指定 Profile（**不含 reload**）。
 * 顺序固定：先做跨 Profile 前置清理，再镜像 token，最后写激活态；
 * 调用方必须紧接一次 location.reload()，否则 SHEET_CHAT_SITE 仍是旧地址。
 */
export function switchProfile(id: string): ServerProfile {
    const profile = getProfile(id);
    if (!profile) throw new Error('企业端不存在');
    // 跨 Profile 串味防护：A 服的桌面设备 deviceId 会残留成 B 服的执行面
    localStorage.removeItem('current_project');
    setLocalStore(KEY_ACTIVE, id);
    mirrorToken(id);
    return profile;
}

/**
 * current_project 与 Profile 的绑定校验，在 site.mobile.ts 初始化时调用一次。
 * 老数据没有 profileId 字段 → 认领为当前 Profile；
 * 已有 profileId 但不等于当前激活项 → 丢弃，防止把 B 服请求打到 A 服设备。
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

// ── 与企业服的连通性 / 登录 ──────────────────────────────────────────────

function fetchWithTimeout(url: string, config: RequestInit, ms = 8000): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { ...config, signal: ctrl.signal }).finally(() =>
        clearTimeout(timer)
    );
}

/** 连通性探测走免鉴权的 /api/version（见 enterprise-chat plugins/auth.ts 白名单） */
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
 * 邮箱密码登录该企业端并把 token 落到该 Profile 名下。
 * 登录路由在 /api/auth/login 与 /auth/login 都注册了，用前者（已实测）。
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
