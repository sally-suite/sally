/** Default workspace project (server sandbox). */
export const DEFAULT_CHAT_PROJECT_ID = 0;

/** Default agent — not shown in URLs for enterprise chat. */
export const DEFAULT_CHAT_AGENT = 'sally';

/**
 * Scope-aware project identity used in chat URLs.
 *
 * Numeric id alone is ambiguous (local default and remote default are both 0;
 * different enterprise sources can share ids), so the URL carries the full
 * `backend:sourceId:id` triple. This is the same key used by `sameProject`
 * in the project list.
 */
export interface ProjectRef {
    backend: 'local' | 'remote';
    /** Enterprise source id; empty string for local or the legacy default remote source. */
    sourceId: string;
    id: number;
}

/** Encode a project into the URL token `backend:sourceId:id`. */
export function encodeProjectRef(p: { backend?: string; sourceId?: string; id: number }): string {
    const backend = (p.backend || 'local') as 'local' | 'remote';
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
    // Need at least two colons: `backend:` + `:id` (sourceId may be empty).
    if (first === -1 || last <= first) return null;
    const backend = raw.slice(0, first);
    const sourceId = raw.slice(first + 1, last);
    const idStr = raw.slice(last + 1);
    if (backend !== 'local' && backend !== 'remote') return null;
    const id = Number(idStr);
    if (!Number.isFinite(id) || id < 0) return null;
    return { backend: backend as 'local' | 'remote', sourceId: sourceId || '', id };
}

/** Compare a ProjectRef against a project object using the same rule as `sameProject`. */
export function projectRefMatches(ref: ProjectRef, p: { backend?: string; sourceId?: string; id: number }): boolean {
    return (
        p.id === ref.id
        && (p.backend || 'local') === ref.backend
        && (p.sourceId || '') === (ref.sourceId || '')
    );
}

/**
 * Parse project id from hash-router location (`#/p/42`, `#/p/42/edit/...`).
 * Returns null when the URL is not project-scoped (e.g. `#/`).
 * Legacy numeric form only (enterprise).
 */
export function parseProjectIdFromLocation(): number | null {
    if (typeof window === 'undefined') return null;
    const raw = (window.location.hash || '').replace(/^#/, '').split('?')[0] || '/';
    const pathname = raw.startsWith('/') ? raw : `/${raw}`;
    const home = pathname.match(/^\/p\/(\d+)$/);
    if (home) {
        const id = Number(home[1]);
        return Number.isFinite(id) && id >= 0 ? id : null;
    }
    const nested = pathname.match(/^\/p\/(\d+)\//);
    if (nested) {
        const id = Number(nested[1]);
        return Number.isFinite(id) && id >= 0 ? id : null;
    }
    return null;
}

/**
 * Parse the scope-aware ProjectRef from the hash-router location.
 * Returns null when the URL is not project-scoped (e.g. `#/`).
 */
export function parseProjectRefFromLocation(): ProjectRef | null {
    if (typeof window === 'undefined') return null;
    const raw = (window.location.hash || '').replace(/^#/, '').split('?')[0] || '/';
    const pathname = raw.startsWith('/') ? raw : `/${raw}`;
    const m = pathname.match(/^\/p\/([^/]+)/);
    if (!m) return null;
    return decodeProjectRef(m[1]);
}

/**
 * Single source of truth for chat project id: explicit `/p/:id` in the hash URL,
 * otherwise the default sandbox project (0). Ignores localStorage.
 * Legacy numeric form only (enterprise).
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
 * Chat home path for a project using the scope-aware `backend:sourceId:id` form.
 * The default local project stays at `/` for clean URLs.
 */
export function chatHomePathForProject(p: { backend?: string; sourceId?: string; id: number }): string {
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

/** True for main chat routes (`/` or `/p/:ref`), not document edit or other apps. */
export function isChatHomePath(pathname: string): boolean {
    const p = pathname || '/';
    if (p === '/') return true;
    return /^\/p\/[^/]+$/.test(p);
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

