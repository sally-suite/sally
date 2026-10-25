/** Default workspace project (server sandbox). */
export const DEFAULT_CHAT_PROJECT_ID = 0;

/** Default agent — not shown in URLs for enterprise chat. */
export const DEFAULT_CHAT_AGENT = 'sally';

/**
 * Parse project id from hash-router location (`#/p/42`, `#/p/42/edit/...`).
 * Returns null when the URL is not project-scoped (e.g. `#/`).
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
 * Single source of truth for chat project id: explicit `/p/:id` in the hash URL,
 * otherwise the default sandbox project (0). Ignores localStorage.
 */
export function resolveChatProjectIdFromLocation(): number {
    const urlId = parseProjectIdFromLocation();
    return urlId ?? DEFAULT_CHAT_PROJECT_ID;
}

/** Chat home path for a project. Default project uses `/` (no `/p/0`). */
export function chatHomePath(projectId: number): string {
    if (projectId === DEFAULT_CHAT_PROJECT_ID) return '/';
    return `/p/${projectId}`;
}

/** True for main chat routes (`/` or `/p/:id`), not document edit or other apps. */
export function isChatHomePath(pathname: string): boolean {
    const p = pathname || '/';
    if (p === '/') return true;
    return /^\/p\/\d+$/.test(p);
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
