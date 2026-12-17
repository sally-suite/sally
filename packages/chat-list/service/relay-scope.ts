import request from 'chat-list/utils/request';
import { getLocalStore, getToken, USER_TOKEN } from 'chat-list/local/local';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Relay scope (docs §5/6): enterprise web / mobile route desktop-project execution
 * (agent-loop, history, file, chat_proxy, etc.) through POST /api/relay/device/:id/exec;
 * account, models, and device APIs still hit the enterprise server directly.
 *
 * Independent of desk backend-scope: no desk-only deps; desk builds never activate
 * desktop projects — zero change to existing desk behavior.
 */

/** Desktop LLM sourceId alias: desk resolveSource('enterprise') = default enterprise source */
export const DESKTOP_LLM_SOURCE_ID = 'enterprise';

export interface RelayScopeState {
    deviceId: string;
    deviceName: string;
}

export interface RelayDevice {
    id?: number;
    deviceId: string;
    deviceName: string;
    platform: string;
    appVersion?: string;
    online: boolean;
    authorizedAt?: string;
    lastOnlineAt?: string;
}

let activeRelayScope: RelayScopeState | null = null;

const RELAY_SCOPE_EVENT = 'relay_scope_changed';

/** Account fingerprint when scope is written (separate key from current_project writers) */
const SCOPE_OWNER_KEY = 'relay_scope_owner';

/**
 * Fingerprint of the logged-in account from the enterprise JWT in localStorage.
 * Matches server exec ownership checks. Returns '' when unavailable — callers skip checks.
 */
function currentAccountFingerprint(): string {
    try {
        const token = getLocalStore(USER_TOKEN) || '';
        const payload = token.split('.')[1];
        if (!payload) return '';
        const b64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        const json = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
        return String(json?.userId ?? json?.email ?? '');
    } catch {
        return '';
    }
}

export function getActiveRelayScope(): RelayScopeState | null {
    return activeRelayScope;
}

function setRelayScope(scope: RelayScopeState | null): void {
    activeRelayScope = scope;
    if (typeof window !== 'undefined') {
        // Record scope owner for restore after account switch (restoreRelayScopeFromStorage)
        // Clear stale fingerprint when JWT missing — prefer under-blocking to wrong blocks
        const fp = currentAccountFingerprint();
        if (scope && fp) localStorage.setItem(SCOPE_OWNER_KEY, fp);
        else localStorage.removeItem(SCOPE_OWNER_KEY);
        window.dispatchEvent(new CustomEvent(RELAY_SCOPE_EVENT, { detail: scope }));
    }
}

export function onRelayScopeChanged(handler: (scope: RelayScopeState | null) => void): () => void {
    if (typeof window === 'undefined') return () => { };
    window.addEventListener(RELAY_SCOPE_EVENT, (e) => handler((e as CustomEvent).detail));
    return () => window.removeEventListener(RELAY_SCOPE_EVENT, (e) => handler((e as CustomEvent).detail));
}

/** desktop project → relay scope (null = direct enterprise connection) */
export function resolveRelayScopeForProject(project: IProject | null | undefined): RelayScopeState | null {
    if (project?.backend === 'desktop' && project.deviceId) {
        return { deviceId: project.deviceId, deviceName: project.sourceLabel || project.name || 'Desktop' };
    }
    return null;
}

/** Sync relay scope on project switch (enterprise web / mobile) */
export function applyProjectRelayScope(project: IProject | null | undefined): void {
    setRelayScope(resolveRelayScopeForProject(project));
}

/** Restore relay scope from localStorage.current_project on startup */
export function restoreRelayScopeFromStorage(): void {
    try {
        const raw = localStorage.getItem('current_project');
        if (!raw) {
            setRelayScope(null);
            return;
        }
        const project = JSON.parse(raw) as IProject;
        // Account switch guard: shared localStorage — previous user's desktop project
        // is not authorized for the new user. Keeping it yields 403 on relayed calls.
        if (project?.backend === 'desktop') {
            const fp = currentAccountFingerprint();
            const owner = localStorage.getItem(SCOPE_OWNER_KEY) || '';
            if (fp && owner && owner !== fp) {
                localStorage.removeItem('current_project');
                setRelayScope(null);
                return;
            }
        }
        applyProjectRelayScope(project);
    } catch {
        setRelayScope(null);
    }
}

/**
 * Whether the logged-in account **paired** this device (row present in /api/relay/devices).
 * Use pairing, not online: offline is often just sleep; missing row means wrong account or revoked.
 * null = list request failed — keep current project, do not treat as unp paired.
 *
 * Short cache: URL restore and project list both probe once per ~5s during init.
 */
let pairingSnapshot: { at: number; deviceIds: Set<string> } | null = null;

export async function isRelayDevicePaired(deviceId?: string): Promise<boolean | null> {
    if (!deviceId) return false;
    if (!pairingSnapshot || Date.now() - pairingSnapshot.at > 5_000) {
        try {
            const res: any = await request.get('/api/relay/devices');
            const list: RelayDevice[] = Array.isArray(res) ? res : (res?.data || []);
            pairingSnapshot = { at: Date.now(), deviceIds: new Set(list.map((d) => d.deviceId)) };
        } catch {
            // Do not cache failures — retry next check
            return null;
        }
    }
    return pairingSnapshot.deviceIds.has(deviceId);
}

/** Temporarily scope to a device for one async operation, then restore */
export async function withRelayScope<T>(scope: RelayScopeState, fn: () => Promise<T>): Promise<T> {
    const prev = activeRelayScope;
    setRelayScope(scope);
    try {
        return await fn();
    } finally {
        setRelayScope(prev);
    }
}

/**
 * Active desktop project for non-React callers.
 * RelayScopeState has only deviceId; transit needs projectId from current_project.
 * null for non-desktop — callers keep direct enterprise reads.
 */
export function getDesktopPreviewProject(): { deviceId: string; id: number } | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem('current_project');
        if (!raw) return null;
        const project = JSON.parse(raw) as IProject;
        if (project?.backend !== 'desktop' || !project.deviceId) return null;
        const id = Number(project.id);
        if (!Number.isFinite(id)) return null;
        return { deviceId: project.deviceId, id };
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------------------
// Relay exec envelope (HTTP-over-WS, docs §6.3)
// ---------------------------------------------------------------------------

export interface RelayExecEnvelope {
    reqId: string;
    method: string;
    path: string;
    headers: Record<string, string>;
    bodyBase64?: string;
}

export function encodeUtf8Base64(str: string): string {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
}

let relayReqCounter = 0;

export function buildExecEnvelope(
    method: string,
    path: string,
    headers: Record<string, string> = {},
    bodyStr?: string,
): RelayExecEnvelope {
    relayReqCounter += 1;
    return {
        reqId: `web-${Date.now()}-${relayReqCounter}`,
        method,
        path,
        headers,
        bodyBase64: bodyStr !== undefined ? encodeUtf8Base64(bodyStr) : undefined,
    };
}

/**
 * Prefix whitelist for desktop execution APIs — only matches are relayed.
 * /api/project is excluded so cloud project lists are not hijacked to desktop lists;
 * desktop lists use relayExecJson explicitly.
 */
const RELAY_ROUTED_PREFIXES = [
    '/api/agent-loop',
    '/api/agent/',
    '/api/history',
    '/api/file',
    '/api/chat_proxy',
    '/api/message',
    '/api/workspace',
    '/api/skill',
    '/api/skillhub',
    '/api/wiki',
    '/api/pandoc',
    // Skills store (~/.Sally/skills on the device): when a desktop device is
    // connected, the agent runs there with its own skills dir — the skills UI
    // must read/write the same store, not the enterprise server sandbox.
    '/api/sally-file',
    // User-skill endpoints (slash-command list, skill instructions, create/
    // delete). The device's get_skills reads ~/.Sally/skills, keeping the
    // composer skill list consistent with the skills page. Precise prefixes —
    // the rest of /api/user (auth, profile, quota) must stay on the server.
    '/api/user/get_skills',
    '/api/user/add_skill',
    '/api/user/remove_skill',
];

export function isRelayRoutedPath(url: string): boolean {
    return RELAY_ROUTED_PREFIXES.some(
        (p) => url === p || url.startsWith(`${p}/`) || url.startsWith(`${p}?`),
    );
}

/**
 * Inject enterprise sourceId for desktop LLM routes (agent-loop / chat_proxy).
 * Desk forwards via default enterprise source (desk-chat chat-proxy / agent-loop llm).
 */
function injectDesktopLlmSource(path: string, bodyStr?: string): string | undefined {
    if (!bodyStr) return bodyStr;
    try {
        const parsed = JSON.parse(bodyStr);
        if (path.startsWith('/api/agent-loop/') && parsed.modelSourceId === undefined) {
            parsed.modelSourceId = DESKTOP_LLM_SOURCE_ID;
        }
        if (path.startsWith('/api/chat_proxy') && parsed.sourceId === undefined) {
            parsed.sourceId = DESKTOP_LLM_SOURCE_ID;
        }
        return JSON.stringify(parsed);
    } catch {
        return bodyStr;
    }
}

/**
 * Prepare relay rewrite for request.ts; null means no relay.
 * relayScopeOverride（§5.5）：按请求指定中继目标 —— undefined 沿用全局 activeRelayScope；
 * null 显式不中继（会话属于云项目时，即使当前激活了电脑端项目也不改写）；
 * 对象则中继到指定设备（会话属于电脑端项目时，切走后 cancel / status / re-attach 仍打对设备）。
 */
export function rewriteToRelayExec(
    url: string,
    method: string | undefined,
    body: any,
    relayScopeOverride?: RelayScopeState | null,
): { url: string; method: string; body?: string } | null {
    const scope = relayScopeOverride !== undefined ? relayScopeOverride : getActiveRelayScope();
    if (!scope) return null;
    if (url.startsWith('http')) return null; // Do not rewrite absolute URLs
    if (!isRelayRoutedPath(url)) return null;
    if (body instanceof FormData) return null; // Phase 1: multipart not relayed

    const upper = (method || 'GET').toUpperCase();
    const bodyStr = typeof body === 'string'
        ? body
        : (body === undefined || body === null ? (upper === 'GET' || upper === 'HEAD' ? undefined : JSON.stringify({})) : JSON.stringify(body));
    const envelope = buildExecEnvelope(
        upper,
        url,
        bodyStr !== undefined ? { 'Content-Type': 'application/json' } : {},
        injectDesktopLlmSource(url, bodyStr),
    );
    return {
        url: `/api/relay/device/${encodeURIComponent(scope.deviceId)}/exec`,
        method: 'POST',
        body: JSON.stringify(envelope),
    };
}

// ---------------------------------------------------------------------------
// Device management API (shared with mobile)
// ---------------------------------------------------------------------------

export async function listRelayDevices(): Promise<RelayDevice[]> {
    try {
        const res: any = await request.get('/api/relay/devices');
        return Array.isArray(res) ? res : (res?.data || []);
    } catch (e) {
        console.error('listRelayDevices failed:', e);
        return [];
    }
}

export async function renameRelayDevice(deviceId: string, deviceName: string): Promise<void> {
    await request.post(`/api/relay/device/${encodeURIComponent(deviceId)}`, { deviceName });
}

export async function revokeRelayDevice(deviceId: string): Promise<void> {
    // request has no del helper — use interceptFetch with DELETE
    await request.interceptFetch(`/api/relay/device/${encodeURIComponent(deviceId)}`, { method: 'DELETE' } as any);
}

/** One-off JSON relay exec without changing global scope */
export async function relayExecJson<T = any>(deviceId: string, method: string, path: string, body?: any): Promise<T> {
    const upper = method.toUpperCase();
    const bodyStr = body !== undefined ? JSON.stringify(body) : (upper === 'GET' ? undefined : JSON.stringify({}));
    const envelope = buildExecEnvelope(upper, path, bodyStr !== undefined ? { 'Content-Type': 'application/json' } : {}, bodyStr);
    const res: any = await request.post(`/api/relay/device/${encodeURIComponent(deviceId)}/exec`, envelope);
    return res as T;
}

/** Tag rows as desktop projects when merging device lists */
export function tagDesktopProjects(rows: any[], device: RelayDevice): IProject[] {
    return (rows || []).map((p) => ({
        ...p,
        backend: 'desktop' as const,
        deviceId: device.deviceId,
        sourceLabel: device.deviceName,
        // Default row synthesized on desk; legacy builds omit isDefault — infer from id===0
        isDefault: p.isDefault === true || p.id === 0,
    }));
}

/**
 * Ensure a default desktop project row exists.
 * New desk builds synthesize it in get_projects; legacy fallback via relay default_project.
 * Default project is never stored on enterprise — relay is transport only (docs 6.4).
 */
export async function ensureDesktopDefaultProject(rows: IProject[], device: RelayDevice): Promise<IProject[]> {
    if (rows.some((p) => p.id === 0)) return rows;
    let config: { name?: string; path?: string } = {};
    try {
        config = await relayExecJson(device.deviceId, 'GET', '/api/project/default_project') || {};
    } catch {
        /* Legacy route missing or offline: still add row so default project is selectable */
    }
    const defaultRow: IProject = {
        id: 0,
        name: config?.name || '',
        email: '',
        storage: 'local',
        path: config?.path || '',
        isDefault: true,
        backend: 'desktop',
        deviceId: device.deviceId,
        sourceLabel: device.deviceName,
    };
    return [defaultRow, ...rows];
}

// ---------------------------------------------------------------------------
// File cloud transit (docs §6.5): bytes not over relay WS
// ---------------------------------------------------------------------------

export interface RelayTransitFile {
    transitId: string;
    fileName: string;
    size?: number;
    contentType?: string;
    /** Source unchanged; reused staged copy (zero-byte round) */
    reused?: boolean;
    /** Enterprise download path without token, e.g. /api/relay/file-transit/:transitId */
    downloadPath: string;
}

/**
 * In-flight dedupe: concurrent previews share one transit command.
 * No URL cache — transitId is content-derived; repeat calls are cheap and return reused.
 */
const transitInflight = new Map<string, Promise<RelayTransitFile>>();

/**
 * Start file transit: enterprise tells desk to read and HTTPS-upload to staging.
 * Bytes always over HTTPS, not relay WS.
 */
export function requestFileTransit(deviceId: string, projectId: number, filePath: string): Promise<RelayTransitFile> {
    const key = `${deviceId}:${projectId}:${filePath}`;
    const pending = transitInflight.get(key);
    if (pending) return pending;
    const task = (async (): Promise<RelayTransitFile> => {
        const res: any = await request.post(
            `/api/relay/device/${encodeURIComponent(deviceId)}/transit`,
            { projectId, filePath },
        );
        const data = res?.data || res;
        if (!data?.downloadPath) {
            throw new Error(res?.message || 'Transit request failed');
        }
        return data as RelayTransitFile;
    })();
    transitInflight.set(key, task);
    task.finally(() => {
        if (transitInflight.get(key) === task) transitInflight.delete(key);
    }).catch(() => { /* rejection handled by caller */ });
    return task;
}

/**
 * Build absolute transit URL for download / img / iframe / PDF.
 * disposition=inline only when type whitelist allows; HTML/SVG fall back to attachment.
 */
export function buildTransitFileUrl(
    downloadPath: string,
    opts?: { disposition?: 'inline' | 'attachment' },
): string {
    const token = getLocalStore(USER_TOKEN) || '';
    const sep = downloadPath.includes('?') ? '&' : '?';
    const disp = opts?.disposition ? `&disposition=${opts.disposition}` : '';
    // Transit always on enterprise. Mobile WebView origin is capacitor://localhost — use absolute URL.
    const origin = SHEET_CHAT_SITE || window.location.origin;
    return `${origin}${downloadPath}${sep}token=${encodeURIComponent(token)}${disp}`;
}

export interface RelayDirBundle {
    bundleId: string;
    /** Absolute base href URL (credential in path, trailing /) */
    baseHref: string;
    dirPath: string;
    files: number;
    totalBytes: number;
    /** Directory unchanged; zero-byte upload this round */
    reused: boolean;
    /** Truncated by bundle budget — child assets may be missing */
    truncated: boolean;
}

/** One in-flight dir bundle per key (bundleId is idempotent) */
const dirBundleInflight = new Map<string, Promise<RelayDirBundle>>();

/**
 * Mirror an HTML directory to enterprise for a `<base href>` prefix (docs 8.3 / 14.2 A#7).
 * Lets the browser resolve relative assets; blob previews lack a base and broke rendering before.
 */
export function requestDirBundle(
    project: { deviceId: string; id: number },
    dirPath: string,
): Promise<RelayDirBundle> {
    const key = `${project.deviceId}:${project.id}:${dirPath}`;
    const pending = dirBundleInflight.get(key);
    if (pending) return pending;
    const task = (async (): Promise<RelayDirBundle> => {
        const res: any = await request.post(
            `/api/relay/device/${encodeURIComponent(project.deviceId)}/transit-dir`,
            { projectId: project.id, dirPath },
        );
        const data = res?.data || res;
        if (!data?.bundleId || !data?.basePath) {
            throw new Error(res?.message || 'Directory bundle failed');
        }
        const origin = SHEET_CHAT_SITE || window.location.origin;
        // basePath carries bundle credential in the path, not query (RFC 3986 §5.3 base resolution)
        const baseHref = `${origin}${data.basePath}`;
        return {
            bundleId: data.bundleId,
            baseHref,
            dirPath: data.dirPath || dirPath,
            files: Number(data.files) || 0,
            totalBytes: Number(data.totalBytes) || 0,
            reused: !!data.reused,
            truncated: !!data.truncated,
        };
    })();
    dirBundleInflight.set(key, task);
    task.finally(() => {
        if (dirBundleInflight.get(key) === task) dirBundleInflight.delete(key);
    }).catch(() => { /* caller surfaces errors */ });
    return task;
}

/** Download desktop file via transit URL */
export async function downloadDesktopFileViaTransit(
    project: { deviceId: string; id: number },
    filePath: string,
): Promise<void> {
    const info = await requestFileTransit(project.deviceId, project.id, filePath);
    const url = buildTransitFileUrl(info.downloadPath);
    const link = document.createElement('a');
    link.href = url;
    link.download = info.fileName || filePath.split('/').pop() || 'file';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

/** Inline preview URL for desktop files (images/PDF/text; others may download) */
export async function getDesktopFilePreviewUrl(
    project: { deviceId: string; id: number },
    filePath: string,
): Promise<RelayTransitFile & { url: string }> {
    const info = await requestFileTransit(project.deviceId, project.id, filePath);
    return { ...info, url: buildTransitFileUrl(info.downloadPath, { disposition: 'inline' }) };
}

/**
 * Fetch desktop file bytes via HTTPS transit (not readBlob / relay exec).
 */
export async function fetchDesktopFileBlob(
    project: { deviceId: string; id: number },
    filePath: string,
): Promise<{ blob: Blob; fileName: string; contentType: string }> {
    const info = await requestFileTransit(project.deviceId, project.id, filePath);
    const resp = await fetch(buildTransitFileUrl(info.downloadPath));
    if (!resp.ok) {
        throw new Error(`Transit fetch failed (${resp.status})`);
    }
    const blob = await resp.blob();
    return {
        blob,
        fileName: info.fileName || filePath.split('/').pop() || 'file',
        contentType: info.contentType || blob.type || 'application/octet-stream',
    };
}

/**
 * Write desktop project files via cloud transit (docs 6.5 / 14.2 A#1).
 * Two steps: POST transit/stash (multipart), then transit/pull on desk.
 * /api/relay/* is not relay-routed; stash uses raw fetch to preserve multipart boundaries.
 */
export async function writeDesktopFileViaTransit(
    project: { deviceId: string; id: number },
    filePath: string,
    blob: Blob,
    opts?: { overwrite?: boolean; fileName?: string },
): Promise<void> {
    const form = new FormData();
    form.append('file', blob, opts?.fileName || filePath.split('/').filter(Boolean).pop() || 'file');
    const query = new URLSearchParams({
        deviceId: project.deviceId,
        projectId: String(project.id),
        filePath,
    });
    const token = await getToken();
    const stashResp = await fetch(`${SHEET_CHAT_SITE}/api/relay/transit/stash?${query.toString()}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
    });
    const stashJson = await stashResp.json().catch(() => null);
    if (!stashResp.ok || !stashJson || stashJson.code !== 0) {
        throw new Error(stashJson?.message || `Transit stash failed (${stashResp.status})`);
    }
    // Pull may take up to ~50MB — timeout aligned with enterprise 300s limit
    await request.post(
        `/api/relay/device/${encodeURIComponent(project.deviceId)}/transit/pull`,
        { projectId: project.id, filePath, overwrite: opts?.overwrite !== false },
    );
}
