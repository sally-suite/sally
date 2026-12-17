/** Default workspace project (server sandbox). */
export const DEFAULT_CHAT_PROJECT_ID = 0;

/** Default agent — not shown in URLs for enterprise chat. */
export const DEFAULT_CHAT_AGENT = 'sally';

/**
 * 默认项目是「虚拟行」：不落库，由各后端在列表 handler 里读时合成，id 固定为 0。
 * 优先看后端显式给出的 `isDefault`，`id === 0` 兜住旧版后端与客户端合成的行。
 *
 * 注意每台电脑都有自己的默认项目、id 同样是 0，所以「哪台机器的默认项目」
 * 只能靠 backend + deviceId 区分，不能只看 id。
 */
export function isDefaultProject(p: { id?: number; isDefault?: boolean } | null | undefined): boolean {
    return p?.isDefault === true || p?.id === DEFAULT_CHAT_PROJECT_ID;
}

/** 当前宿主（企业云端）的默认项目：UI 标签、分享/成员等约束用它，排除电脑端的同名默认项。 */
export function isHostDefaultProject(
    p: { id?: number; isDefault?: boolean; backend?: string } | null | undefined,
): boolean {
    return isDefaultProject(p) && p?.backend !== 'desktop';
}

/**
 * Scope-aware project identity used in chat URLs.
 *
 * Numeric id alone is ambiguous (local default and remote default are both 0;
 * different enterprise sources can share ids; every relay computer has its own
 * default project with id 0 too), so the URL carries the full
 * `backend:owner:id` triple. This is the same key used by `sameProject`
 * in the project list.
 */
export interface ProjectRef {
    backend: 'local' | 'remote' | 'desktop';
    /** Enterprise source id; empty string for local or the legacy default remote source. */
    sourceId: string;
    /** Desktop only: owning relay device id (URL-encoded inside the token). */
    deviceId?: string;
    id: number;
}

/** Encode a project into the URL token `backend:owner:id`. */
export function encodeProjectRef(
    p: { backend?: string; sourceId?: string; deviceId?: string; id: number },
): string {
    const backend = (p.backend || 'local') as ProjectRef['backend'];
    // 电脑端项目必须带上 deviceId，否则同一账号下多台电脑的同 id 项目会撞车。
    if (backend === 'desktop') return `desktop:${encodeURIComponent(p.deviceId || '')}:${p.id}`;
    return `${backend}:${p.sourceId || ''}:${p.id}`;
}

/**
 * Decode a URL token into a ProjectRef.
 *
 * Accepts the scoped triple `backend:sourceId:id` and the legacy numeric `id`
 * (legacy numeric ids are treated as remote — the enterprise convention).
 *
 * NOTE: `sourceId` may itself contain colons (enterprise source ids look like
 * `ent:<guid>`), so the token can be `remote:ent:<guid>:5`. We therefore split
 * on the FIRST colon (backend) and the LAST colon (id); everything in between
 * is the sourceId.
 */
export function decodeProjectRef(raw: string): ProjectRef | null {
    if (/^\d+$/.test(raw)) {
        const id = Number(raw);
        return Number.isFinite(id) && id >= 0 ? { backend: 'remote', sourceId: '', id } : null;
    }
    const first = raw.indexOf(':');
    const last = raw.lastIndexOf(':');
    // Need at least two colons: `backend:` + `:id` (owner may be empty).
    if (first === -1 || last <= first) return null;
    const backend = raw.slice(0, first);
    const owner = raw.slice(first + 1, last);
    const idStr = raw.slice(last + 1);
    if (backend !== 'local' && backend !== 'remote' && backend !== 'desktop') return null;
    const id = Number(idStr);
    if (!Number.isFinite(id) || id < 0) return null;
    if (backend === 'desktop') {
        let deviceId = owner;
        try {
            deviceId = decodeURIComponent(owner);
        } catch {
            /* 非标准转义：按原样用 */
        }
        // 没有 deviceId 的 desktop token 无法定位到具体电脑，视为无效。
        if (!deviceId) return null;
        return { backend: 'desktop', sourceId: '', deviceId, id };
    }
    return { backend: backend as 'local' | 'remote', sourceId: owner || '', id };
}

/** Compare a ProjectRef against a project object using the same rule as `sameProject`. */
export function projectRefMatches(
    ref: ProjectRef,
    p: { backend?: string; sourceId?: string; deviceId?: string; id: number },
): boolean {
    if (ref.backend === 'desktop') {
        return p.backend === 'desktop' && (p.deviceId || '') === (ref.deviceId || '') && p.id === ref.id;
    }
    return (
        p.id === ref.id
        && (p.backend || 'local') === ref.backend
        && (p.sourceId || '') === (ref.sourceId || '')
    );
}

function normalizePathname(pathname: string): string {
    const raw = (pathname || '/').split('?')[0] || '/';
    return raw.startsWith('/') ? raw : `/${raw}`;
}

/**
 * Parse enterprise numeric project id from a React Router `location.pathname`
 * (`/p/42`, `/p/42/...`). Returns null when not project-scoped (e.g. `/`).
 */
export function parseProjectIdFromPathname(pathname: string): number | null {
    const p = normalizePathname(pathname);
    const home = p.match(/^\/p\/(\d+)$/);
    if (home) {
        const id = Number(home[1]);
        return Number.isFinite(id) && id >= 0 ? id : null;
    }
    const nested = p.match(/^\/p\/(\d+)(?:\/|$)/);
    if (nested) {
        const id = Number(nested[1]);
        return Number.isFinite(id) && id >= 0 ? id : null;
    }
    return null;
}

/**
 * Parse scope-aware ProjectRef from `location.pathname` (`/p/local::0`, `/p/5`, …).
 */
export function parseProjectRefFromPathname(pathname: string): ProjectRef | null {
    const p = normalizePathname(pathname);
    const m = p.match(/^\/p\/([^/]+)/);
    if (!m) return null;
    return decodeProjectRef(m[1]);
}

/**
 * @deprecated Prefer `parseProjectIdFromPathname(useLocation().pathname)`.
 * Hash fallback for code outside the router tree (e.g. native shell).
 */
export function parseProjectIdFromLocation(): number | null {
    if (typeof window === 'undefined') return null;
    const raw = (window.location.hash || '').replace(/^#/, '').split('?')[0] || '/';
    return parseProjectIdFromPathname(raw);
}

/**
 * @deprecated Prefer `parseProjectRefFromPathname(useLocation().pathname)`.
 */
export function parseProjectRefFromLocation(): ProjectRef | null {
    if (typeof window === 'undefined') return null;
    const raw = (window.location.hash || '').replace(/^#/, '').split('?')[0] || '/';
    return parseProjectRefFromPathname(raw);
}

/**
 * @deprecated URL truth is owned by `ProjectUrlSync` via router pathname.
 */
export function resolveChatProjectIdFromLocation(): number {
    const urlId = parseProjectIdFromLocation();
    return urlId ?? DEFAULT_CHAT_PROJECT_ID;
}

/** Chat home path for a project (legacy numeric form, enterprise). Default project uses `/`. */
export function chatHomePath(projectId: number): string {
    if (projectId === DEFAULT_CHAT_PROJECT_ID) return '/';
    return `/p/${projectId}`;
}

/**
 * Chat home path for a project using the scope-aware `backend:owner:id` form.
 * The default *local* project stays at `/` for clean URLs; the default project
 * of a relay computer keeps its own token (`/p/desktop:<deviceId>:0`) so it
 * never collides with the host's `/` default.
 */
export function chatHomePathForProject(
    p: { backend?: string; sourceId?: string; deviceId?: string; id: number },
): string {
    const backend = p.backend || 'local';
    if (backend === 'local' && p.id === DEFAULT_CHAT_PROJECT_ID) return '/';
    return `/p/${encodeProjectRef(p)}`;
}

/**
 * Join a sub-path (e.g. `skills`, `files`) onto a project home path.
 * The default local project's home is `/` — naive `${home}/${sub}` would
 * produce a leading double slash which react-router collapses back to `/`.
 */
export function joinProjectHomePath(projectHome: string, sub: string): string {
    // '/' or '' are the default-local home — strip to '' so we get `/skills`.
    const base = projectHome.replace(/\/+$/, '');
    return `${base}/${sub}`;
}

/**
 * When switching projects, keep the sub-view the user is currently on
 * (today only `files`): `/p/5/files` → `/p/6/files`, chat home → chat home.
 */
export function parseSourceInstanceIdFromPathname(pathname: string): string | null {
    const p = normalizePathname(pathname);
    const match = p.match(/\/source\/([^/]+)$/);
    return match ? decodeURIComponent(match[1]) : null;
}

export function isProjectLibraryPath(pathname: string): boolean {
    const p = normalizePathname(pathname);
    if (p === '/files' || p.endsWith('/files')) return true;
    return /\/source\/[^/]+$/.test(p);
}

/** Core files workspace route only (not plugin `/source/…` libraries). */
export function isCoreFilesRoute(pathname: string): boolean {
    const p = normalizePathname(pathname);
    return p === '/files' || p.endsWith('/files');
}

/** Global skills library route (not project-scoped). */
export function isSkillsRoute(pathname: string): boolean {
    return normalizePathname(pathname) === '/skills';
}

/** Stable key for library sub-routes (files vs one plugin instance). Used to reset preview on nav. */
export function libraryRouteKey(pathname: string): string {
    if (isCoreFilesRoute(pathname)) return 'core:files';
    const instanceId = parseSourceInstanceIdFromPathname(pathname);
    return instanceId ? `source:${instanceId}` : normalizePathname(pathname);
}

export function joinProjectSourcePath(projectHome: string, instanceId: string): string {
    return joinProjectHomePath(projectHome, `source/${encodeURIComponent(instanceId)}`);
}

export function projectHomeWithActiveView(pathname: string, projectHome: string): string {
    const p = pathname || '';
    if (p.endsWith('/files') || p === '/files') {
        return joinProjectHomePath(projectHome, 'files');
    }
    const instanceId = parseSourceInstanceIdFromPathname(p);
    if (instanceId) {
        return joinProjectSourcePath(projectHome, instanceId);
    }
    return projectHome;
}

/** True for main chat routes (`/` or `/p/:ref`), not document edit or other apps. */
export function isChatHomePath(pathname: string): boolean {
    const p = pathname || '/';
    if (p === '/') return true;
    return /^\/p\/[^/]+$/.test(p);
}

/**
 * Routes where `ChatWorkspace` owns the preview column (chat home + agent URLs),
 * as opposed to `ProjectWorkspaceShell` on files / plugin library routes.
 */
export function isChatWorkspacePreviewRoute(pathname: string): boolean {
    const p = normalizePathname(pathname);
    if (isSkillsRoute(p)) return false;
    if (isProjectLibraryPath(p)) return false;
    if (/\/edit(?:\/|$)/.test(p)) return false;
    return true;
}

/** Agent segment in URL (future); hidden for default agent and when only one agent exists. */
export function chatPathWithAgent(projectId: number, agent?: string): string {
    const base = chatHomePath(projectId);
    const a = agent?.trim();
    if (!a || a === DEFAULT_CHAT_AGENT) return base;
    if (projectId === DEFAULT_CHAT_PROJECT_ID) return `/${a}`;
    return `/p/${projectId}/${a}`;
}

export function readStoredProjectId(): number | null {
    try {
        const saved = localStorage.getItem('current_project');
        if (!saved) return null;
        const parsed = JSON.parse(saved) as { id?: number };
        if (typeof parsed?.id === 'number' && parsed.id >= 0) return parsed.id;
    } catch {
        /* ignore */
    }
    return null;
}

