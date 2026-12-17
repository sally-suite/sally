import { useCallback, useContext, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import api from '@api/index';
import userApi from '@api/user';
import { UserContext } from 'chat-list/store/userContext';
import { IProject } from 'chat-list/types/api/user';
import {
  applyProjectBackendScope,
  restoreBackendScopeFromStorage,
  withLocalScope,
  withRemoteScope,
  withSourceScope,
} from 'chat-list/service/backend-scope';
import { getRemoteSources, isRemoteAuthenticated, RemoteSourceInfo } from 'chat-list/local/remote';
import type { RequestConfig } from 'chat-list/utils/request';
import { useProjectState } from 'chat-list/store/chat-adapter';

const DEFAULT_PROJECT_ID = 0;

function tagLocalProjects(list: IProject[]): IProject[] {
  return (list || []).map((p) => ({ ...p, backend: 'local' }));
}

function tagRemoteProjects(list: IProject[], sourceId: string, sourceLabel: string): IProject[] {
  return (list || [])
    .filter((p) => p.id !== DEFAULT_PROJECT_ID)
    .map((p) => ({ ...p, backend: 'remote' as const, sourceId, sourceLabel }));
}

/** Per-source section label (falls back through email → baseUrl). */
function sourceLabelOf(source: RemoteSourceInfo): string {
  return source.label || source.email || source.baseUrl;
}

/** Enterprise sources worth querying (connected and valid). */
function activeEnterpriseSources(): RemoteSourceInfo[] {
  return getRemoteSources().filter((s) => s.kind === 'enterprise' && s.status === 'active');
}

interface SourceProjectGroup {
  sourceId: string;
  sourceLabel: string;
  rows: IProject[];
}

function makeDefaultLocal(): IProject {
  return {
    id: DEFAULT_PROJECT_ID,
    name: 'Default Project',
    description: 'Default workspace for file uploads and documents',
    email: '',
    storage: 'local',
    path: '/',
    backend: 'local',
  };
}

function makeDefaultRemote(): IProject {
  return {
    id: DEFAULT_PROJECT_ID,
    name: 'Default Project (Cloud)',
    description: 'Default enterprise cloud workspace',
    email: '',
    // storage is the storage MEDIUM, not the host: the enterprise server
    // persists files on its own local filesystem, same as the desk server.
    storage: 'local',
    path: '/',
    backend: 'remote',
  };
}

async function buildMergedList(localList: IProject[], groups: SourceProjectGroup[], t: any): Promise<IProject[]> {
  // Default project row is synthesized when the desk handler reads default-project.json;
  // fall back to built-in constants when older desk builds omit it (same as remote below).
  const localDefaultRow = (localList || []).find((p) => p.id === DEFAULT_PROJECT_ID);
  const localDefault: IProject = {
    ...makeDefaultLocal(),
    ...(localDefaultRow || {}),
    id: DEFAULT_PROJECT_ID,
    backend: 'local',
    isDefault: true,
  };
  const localNonDefault = (localList || []).filter((p) => p.id !== DEFAULT_PROJECT_ID);

  const merged: IProject[] = [localDefault, ...tagLocalProjects(localNonDefault)];

  // One section per connected enterprise source; a source whose fetch failed
  // or has no projects still shows (with its default project row).
  for (const group of groups) {
    const defaultRow = group.rows.find((p) => p.id === DEFAULT_PROJECT_ID);
    const remoteDefault: IProject = {
      ...makeDefaultRemote(),
      name: t('desk.project_default_remote', 'Default Project (Cloud)'),
      ...(defaultRow || {}),
      id: DEFAULT_PROJECT_ID,
      backend: 'remote',
      sourceId: group.sourceId,
      sourceLabel: group.sourceLabel,
    };
    merged.push(remoteDefault, ...tagRemoteProjects(group.rows, group.sourceId, group.sourceLabel));
  }

  return merged;
}

/** Desk loads the project list on mount / session sync / sources events; ChatProvider does not call loadProjects again. */
export const PROJECT_LIST_LOAD_ON_CHAT_AUTH = false;

async function fetchProjectPathFor(project: IProject): Promise<string> {
  try {
    applyProjectBackendScope(project);
    const res = await api.fileProjectPath({ projectId: project.id });
    return res?.path ?? '';
  } catch (error) {
    console.error('Failed to fetch project path:', error);
    return '';
  }
}
export default function useProject() {
  const { t } = useTranslation(['base']);
  // Enterprise login / logout flips `user.isRemoteAuthenticated` in the
  // UserContext — reload the merged project list when it changes (no window
  // events; the UserContext user state is the single source of truth).
  const userCtx = useContext(UserContext);
  const remoteAuthed = userCtx?.user?.isRemoteAuthenticated;
  const userLoading = userCtx?.loading;
  const { currentProject, setCurrentProject: setCurrentProjectState, projects, setProjects, projectsLoading: loading, setProjectsLoading: setLoading } = useProjectState();
  // Monotonic request id: discard results from stale (overlapping) loadProjects
  // calls so a slow earlier fetch can't overwrite a newer one or the user's
  // explicit project selection.
  const reqIdRef = useRef(0);
  const isLatestReq = (reqId: number) => reqId === reqIdRef.current;
  const loadDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadProjects = async (options?: { force?: boolean }) => {
    const reqId = ++reqIdRef.current;
    const projectListConfig = options?.force
      ? ({ readCache: false } as RequestConfig)
      : undefined;
    setLoading(true);
    try {
      // Force local scope: when active scope is remote, userApi hits the enterprise server
      // and remote projects can leak into the local list.
      const localList = tagLocalProjects(
        (await withLocalScope(() => userApi.getProjects(null, projectListConfig))) || [],
      );

      // One direct fetch per connected enterprise source (its own token comes
      // from the desk server on demand); per-source failure degrades to an
      // empty section instead of blocking the others.
      const sources = activeEnterpriseSources();
      let groups: SourceProjectGroup[] = [];
      if (sources.length) {
        groups = await Promise.all(
          sources.map(async (source): Promise<SourceProjectGroup> => {
            try {
              const rows = (await withSourceScope(source.id, () => userApi.getProjects(null, projectListConfig))) || [];
              return { sourceId: source.id, sourceLabel: sourceLabelOf(source), rows };
            } catch (e) {
              console.warn('Failed to load remote projects for source', source.id, e);
              return { sourceId: source.id, sourceLabel: sourceLabelOf(source), rows: [] };
            }
          }),
        );
      } else if (isRemoteAuthenticated()) {
        // Sources list not synced yet (startup race): keep the legacy
        // default-source direct fetch alive (rows without sourceId).
        try {
          const rows = (await withRemoteScope(() => userApi.getProjects(null, projectListConfig))) || [];
          groups = [{ sourceId: '', sourceLabel: '', rows }];
        } catch (e) {
          console.warn('Failed to load remote projects', e);
        }
      }

      const merged = await buildMergedList(localList, groups, t);
      // A newer loadProjects (or an explicit setCurrentProject) has superseded
      // this call — drop the stale result to avoid reverting the active project.
      if (!isLatestReq(reqId)) return;
      setProjects(merged);

      // NOTE: loadProjects only fetches the list. The active project is driven
      // by the URL (useProjectUrlSync) and applied via setCurrentProject, so
      // there is no race between list loading and the user's project choice.
      return merged[0] || null;
    } catch (error) {
      console.error('Failed to load projects:', error);
      return null;
    } finally {
      // Only clear loading if we're still the active request.
      if (isLatestReq(reqId)) setLoading(false);
    }
  };

  /** Coalesce bursty startup events (remote_sources_changed / userLoading / remoteAuthed) into one fetch. */
  const scheduleLoadProjects = useCallback(() => {
    if (loadDebounceRef.current) clearTimeout(loadDebounceRef.current);
    loadDebounceRef.current = setTimeout(() => {
      loadDebounceRef.current = null;
      void loadProjects();
    }, 80);
  }, []);

  const setCurrentProject = useCallback(async (project: IProject | null) => {
    // No reqId bump here: loadProjects only fills the list (it never sets the
    // active project), so an in-flight load cannot overwrite this choice.
    // Bumping would make the in-flight request "stale"; it would then skip its
    // own setLoading(false) in `finally` and the list would stay loading forever.
    if (project) {
      let resolved = project;
      // The default local project's folder path is resolved lazily.
      if (resolved.id === DEFAULT_PROJECT_ID && (resolved.backend || 'local') === 'local' && !resolved.path) {
        try {
          const path = await withLocalScope(() => fetchProjectPathFor(resolved));
          resolved = { ...resolved, path };
        } catch (e) {
          console.warn('Failed to fetch default local project path', e);
        }
      }
      const withBackend = { ...resolved, backend: resolved.backend || 'local' };
      setCurrentProjectState(withBackend);
      localStorage.setItem('current_project', JSON.stringify(withBackend));
      applyProjectBackendScope(withBackend);
    } else {
      setCurrentProjectState(null);
      localStorage.removeItem('current_project');
      applyProjectBackendScope(makeDefaultLocal());
    }
  }, []);

  useEffect(() => {
    restoreBackendScopeFromStorage();
    scheduleLoadProjects();
    return () => {
      if (loadDebounceRef.current) clearTimeout(loadDebounceRef.current);
    };
  }, [scheduleLoadProjects]);

  // Adding a second source does NOT flip isRemoteAuthenticated (already
  // authed); the sources-list write is the trigger to refetch per-source
  // projects.
  useEffect(() => {
    const onSourcesChanged = () => scheduleLoadProjects();
    window.addEventListener('remote_sources_changed', onSourcesChanged);
    return () => window.removeEventListener('remote_sources_changed', onSourcesChanged);
  }, [scheduleLoadProjects]);

  // After enterprise session sync (mock:desk still proxies /auth to desk server).
  useEffect(() => {
    if (userLoading) return;
    scheduleLoadProjects();
  }, [userLoading, remoteAuthed, scheduleLoadProjects]);

  return {
    currentProject,
    setCurrentProject,
    projects,
    setProjects,
    loading,
    loadProjects,
  };
}

