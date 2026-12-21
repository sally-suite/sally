/**
 * Desk hybrid backend: route API calls to local desk-chat or remote enterprise
 * based on the active project's `backend` field.
 */
import type { IProject } from 'chat-list/types/api/user';
import { getLastAccount, getToken } from 'chat-list/local/local';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import {
  getRemoteBaseUrl,
  getRemoteToken,
  getRemoteSources,
  isRemoteAuthenticated,
} from 'chat-list/local/remote';
export type ProjectBackendKind = 'local' | 'remote';

export interface BackendScope {
  kind: ProjectBackendKind;
  /** '' = same-origin (local desk server) */
  baseUrl: string;
  getToken: () => Promise<string | undefined>;
}

// Only webpack.mobile*.config.js injects __MOBILE_API_BASE__ via DefinePlugin,
// so the `typeof` check is a **build-time constant**: enter/desk builds are always false,
// and LOCAL_SCOPE.baseUrl stays '' (same-origin) with zero regression.
declare const __MOBILE_API_BASE__: string | undefined;
const IS_MOBILE_BUILD = typeof __MOBILE_API_BASE__ !== 'undefined';

// Desktop OnlyOffice loads the installed plugin via file:// — there is no
// same-origin backend, so relative requests must resolve against the
// SERVER_URL injected at download time (site.desk.ts → window.SERVER_URL).
// Pages served over http(s) (desk server / enterprise) keep same-origin ''.
const IS_FILE_PAGE =
  typeof window !== 'undefined' && window.location.protocol === 'file:';

const LOCAL_SCOPE: BackendScope = {
  kind: 'local',
  // '' = same-origin local desk server; mobile WebView has no same-origin backend,
  // so use the active enterprise server absolute URL (resolved in site.mobile.ts from Profile).
  // kind must stay 'local': 'remote' triggers the request layer's desk /session review path,
  // which does not exist on mobile.
  // file:// (OnlyOffice desktop plugin) has no same-origin either → SERVER_URL.
  baseUrl: IS_MOBILE_BUILD || IS_FILE_PAGE ? SHEET_CHAT_SITE : '',
  getToken: getToken,
};

let activeScope: BackendScope = LOCAL_SCOPE;

export function getActiveBackendScope(): BackendScope {
  return activeScope;
}

export function setActiveBackendScope(scope: BackendScope): void {
  activeScope = scope;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('backend_scope_changed', { detail: scope }));
  }
}

export function resolveScopeForProject(project: IProject | null | undefined): BackendScope {
  if (project?.backend === 'remote' && getRemoteBaseUrl()) {
    const sourceScope = project.sourceId ? getScopeForSource(project.sourceId) : null;
    if (sourceScope) return sourceScope;
    return {
      kind: 'remote',
      baseUrl: normalizeBaseUrl(getRemoteBaseUrl()),
      getToken: getRemoteToken,
    };
  }
  return LOCAL_SCOPE;
}

export function applyProjectBackendScope(project: IProject | null | undefined): void {
  setActiveBackendScope(resolveScopeForProject(project));
}

export function normalizeBaseUrl(url: string): string {
  const trimmed = (url || '').trim().replace(/\/+$/, '');
  return trimmed;
}

/** Origin of the local desk server (Sally activation / enterprise session owner). */
export function getLocalDeskOrigin(): string {
  return LOCAL_SCOPE.baseUrl;
}

/** The local desk server scope, regardless of the active project. */
export function getLocalDeskScope(): BackendScope {
  return LOCAL_SCOPE;
}

/**
 * Run an async operation while the backend scope is FORCED to local.
 * Use for every call that must hit the local desk server regardless of the
 * active project (local project list/create/delete, etc.) — otherwise a
 * remote active scope silently routes these calls to the enterprise server.
 */
export async function withLocalScope<T>(fn: () => Promise<T>): Promise<T> {
  const prev = activeScope;
  setActiveBackendScope(LOCAL_SCOPE);
  try {
    return await fn();
  } finally {
    setActiveBackendScope(prev);
  }
}

/**
 * Explicit "project identity" descriptor that can be embedded in request
 * bodies so async lifecycles (wiki jobs) can route/validate by source
 * instead of the mutable global active scope.
 */
export interface ProjectSourceRef {
    projectId: number;
    backend?: 'local' | 'remote';
    /** Enterprise source id; empty/undefined for local projects. */
    sourceId?: string;
}

/** Build a ProjectSourceRef from the current project (undefined for plain enterprise/local builds). */
export function buildProjectSourceRef(project: IProject | null | undefined): ProjectSourceRef | undefined {
    if (!project || typeof project.id === 'undefined' || project.id === null) return undefined;
    return {
        projectId: project.id,
        backend: project.backend,
        sourceId: project.sourceId,
    };
}

/**
 * Resolve the concrete BackendScope for a project source ref WITHOUT
 * touching the global active scope — no side effects, no
 * backend_scope_changed events (those would make scope listeners like the
 * model selector refetch on every job poll).
 * Throws when a sourceId is specified but not connected — callers must not
 * silently fall back to the local server (poll/cancel would hit 404 / the
 * wrong project anyway).
 */
export function resolveScopeForSourceRef(
    ref: Pick<ProjectSourceRef, 'backend' | 'sourceId'> | null | undefined,
): BackendScope {
    if (ref?.sourceId) {
        const scope = getScopeForSource(ref.sourceId);
        if (!scope) {
            throw new Error(`Source ${ref.sourceId} is not connected`);
        }
        return scope;
    }
    if (ref?.backend === 'remote' && getRemoteBaseUrl()) {
        return {
            kind: 'remote',
            baseUrl: normalizeBaseUrl(getRemoteBaseUrl()),
            getToken: getRemoteToken,
        };
    }
    return LOCAL_SCOPE;
}

/** Run an async operation while the backend scope is FORCED to remote. */
export async function withRemoteScope<T>(fn: () => Promise<T>): Promise<T> {
  const prev = activeScope;
  setActiveBackendScope({
    kind: 'remote',
    baseUrl: normalizeBaseUrl(getRemoteBaseUrl()),
    getToken: getRemoteToken,
  });
  try {
    return await fn();
  } finally {
    setActiveBackendScope(prev);
  }
}

/**
 * Per-source credentials live in the desk server's sources table; the
 * frontend fetches one on demand (GET /sources/:id/token) and keeps it in
 * memory only — never persisted, single-flight per source.
 */
const sourceTokenCache = new Map<string, string>();
const sourceTokenFetching = new Map<string, Promise<string>>();

async function fetchSourceToken(sourceId: string): Promise<string> {
  const cached = sourceTokenCache.get(sourceId);
  if (cached) return cached;
  if (!sourceTokenFetching.has(sourceId)) {
    sourceTokenFetching.set(sourceId, (async () => {
      try {
        const resp = await fetch(`${getLocalDeskOrigin()}/sources/${encodeURIComponent(sourceId)}/token`);
        const json: any = await resp.json().catch(() => null);
        const token = json?.code === 0 ? (json?.data?.token || '') : '';
        if (token) {
          sourceTokenCache.set(sourceId, token);
        }
        return token;
      } catch {
        return '';
      } finally {
        sourceTokenFetching.delete(sourceId);
      }
    })());
  }
  return sourceTokenFetching.get(sourceId)!;
}

export function clearSourceToken(sourceId: string): void {
  sourceTokenCache.delete(sourceId);
}

export function clearAllSourceTokens(): void {
  sourceTokenCache.clear();
}

/** Backend scope for one enterprise source, or null when it is not connected. */
export function getScopeForSource(sourceId: string): BackendScope | null {
  const source = getRemoteSources().find((s) => s.id === sourceId);
  if (!source || !source.baseUrl) return null;
  return {
    kind: 'remote',
    baseUrl: normalizeBaseUrl(source.baseUrl),
    getToken: () => fetchSourceToken(sourceId),
  };
}

/**
 * Run an async operation against one enterprise source (project CRUD, etc.).
 * Throws when the source is not connected — never silently route to another
 * server (delete/create must not land on the wrong host).
 */
export async function withSourceScope<T>(sourceId: string, fn: () => Promise<T>): Promise<T> {
  const scope = getScopeForSource(sourceId);
  if (!scope) {
    throw new Error(`Source ${sourceId} is not connected`);
  }
  const prev = activeScope;
  setActiveBackendScope(scope);
  try {
    return await fn();
  } finally {
    setActiveBackendScope(prev);
  }
}

/** API calls that should use enterprise backend when logged in (models/chat), regardless of project. */
export function getLlmApiScope(): BackendScope {
  if (isRemoteAuthenticated()) {
    return {
      kind: 'remote',
      baseUrl: normalizeBaseUrl(getRemoteBaseUrl()),
      getToken: getRemoteToken,
    };
  }
  return LOCAL_SCOPE;
}

export function restoreBackendScopeFromStorage(): void {
  try {
    const raw = localStorage.getItem('current_project');
    if (!raw) {
      setActiveBackendScope(LOCAL_SCOPE);
      return;
    }
    const project = JSON.parse(raw) as IProject;
    applyProjectBackendScope(project);
  } catch {
    setActiveBackendScope(LOCAL_SCOPE);
  }
}

export async function prepareAuthHeaders(scope: BackendScope): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const token = await scope.getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    const lastAccount = getLastAccount() || '';
    if (lastAccount) {
      headers['request-id'] = lastAccount;
    }
  }
  return headers;
}

/** Pick auth scope for MCP gateway (absolute enterprise URL vs same-origin desk). */
export function resolveScopeForGatewayUrl(gatewayUrl: string): BackendScope {
  const trimmed = (gatewayUrl || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(trimmed)) {
    const url = trimmed.toLowerCase();
    for (const source of getRemoteSources()) {
      const base = normalizeBaseUrl(source.baseUrl).toLowerCase();
      if (base && (url === base || url.startsWith(`${base}/`))) {
        return getScopeForSource(source.id) || LOCAL_SCOPE;
      }
    }
    const remoteBase = normalizeBaseUrl(getRemoteBaseUrl());
    if (remoteBase) {
      const base = remoteBase.toLowerCase();
      if (url === base || url.startsWith(`${base}/`)) {
        return {
          kind: 'remote',
          baseUrl: remoteBase,
          getToken: getRemoteToken,
        };
      }
    }
  }
  return getActiveBackendScope();
}

export async function authHeadersForGatewayUrl(gatewayUrl: string): Promise<Record<string, string>> {
  return prepareAuthHeaders(resolveScopeForGatewayUrl(gatewayUrl));
}
