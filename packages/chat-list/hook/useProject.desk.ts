import { useCallback, useContext, useEffect, useRef, useState } from 'react';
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
    storage: 'remote',
    path: '/',
    backend: 'remote',
  };
}

async function buildMergedList(localList: IProject[], groups: SourceProjectGroup[], t: any): Promise<IProject[]> {
  const localDefault: IProject = { ...makeDefaultLocal() };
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
  const remoteAuthedRef = useRef(remoteAuthed);
  const userWasLoadingRef = useRef(true);
  const [currentProject, setCurrentProjectState] = useState<IProject | null>(null);
  const [projects, setProjects] = useState<IProject[]>([]);
  const [loading, setLoading] = useState(false);

  const loadProjects = async () => {
    setLoading(true);
    try {
      // 强制本地作用域：active scope 是 remote 时 userApi 会打到企业服务器，
      // 导致云端项目（如 test2）混进本地项目列表
      const localList = tagLocalProjects((await withLocalScope(() => userApi.getProjects())) || []);

      // One direct fetch per connected enterprise source (its own token comes
      // from the desk server on demand); per-source failure degrades to an
      // empty section instead of blocking the others.
      const sources = activeEnterpriseSources();
      let groups: SourceProjectGroup[] = [];
      if (sources.length) {
        groups = await Promise.all(
          sources.map(async (source): Promise<SourceProjectGroup> => {
            try {
              const rows = (await withSourceScope(source.id, () => userApi.getProjects())) || [];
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
          const rows = (await withRemoteScope(() => userApi.getProjects())) || [];
          groups = [{ sourceId: '', sourceLabel: '', rows }];
        } catch (e) {
          console.warn('Failed to load remote projects', e);
        }
      }

      const merged = await buildMergedList(localList, groups, t);
      setProjects(merged);

      const savedRaw = localStorage.getItem('current_project');
      let selected: IProject = merged[0] || makeDefaultLocal();
      if (savedRaw) {
        try {
          const saved = JSON.parse(savedRaw) as IProject;
          const match = merged.find(
            (p) =>
              p.id === saved.id
              && (p.backend || 'local') === (saved.backend || 'local')
              && (p.sourceId || '') === (saved.sourceId || ''),
          );
          if (match) {
            // sourceId/sourceLabel come from the merged row: a pre-source
            // saved project must not keep routing to a stale server.
            selected = { ...match, ...saved, backend: match.backend, sourceId: match.sourceId, sourceLabel: match.sourceLabel };
          } else {
            // TEMP DIAGNOSTIC: who reverts the active project to default?
            console.warn('[useProject] saved project not found in merged list, reverting to default',
              { saved, mergedIds: merged.map((p) => `${p.backend || 'local'}:${p.sourceId || ''}:${p.id}`) });
          }
        } catch {
          /* ignore */
        }
      }

      if (selected.id === DEFAULT_PROJECT_ID && selected.backend === 'local' && !selected.path) {
        const path = await withLocalScope(() => fetchProjectPathFor(selected));
        selected = { ...selected, path };
      }

      setCurrentProjectState(selected);
      localStorage.setItem('current_project', JSON.stringify(selected));
      applyProjectBackendScope(selected);
      return selected;
    } catch (error) {
      console.error('Failed to load projects:', error);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const setCurrentProject = useCallback((project: IProject | null) => {
    setCurrentProjectState(project);
    if (project) {
      const withBackend = { ...project, backend: project.backend || 'local' };
      localStorage.setItem('current_project', JSON.stringify(withBackend));
      applyProjectBackendScope(withBackend);
    } else {
      localStorage.removeItem('current_project');
      applyProjectBackendScope(makeDefaultLocal());
    }
  }, []);

  useEffect(() => {
    restoreBackendScopeFromStorage();
    void loadProjects();
  }, []);

  // Adding a second source does NOT flip isRemoteAuthenticated (already
  // authed); the sources-list write is the trigger to refetch per-source
  // projects.
  useEffect(() => {
    const onSourcesChanged = () => void loadProjects();
    window.addEventListener('remote_sources_changed', onSourcesChanged);
    return () => window.removeEventListener('remote_sources_changed', onSourcesChanged);
  }, []);

  // After enterprise session sync (mock:desk still proxies /auth to desk server).
  useEffect(() => {
    if (userLoading) {
      userWasLoadingRef.current = true;
      return;
    }
    if (userWasLoadingRef.current) {
      userWasLoadingRef.current = false;
      void loadProjects();
    }
  }, [userLoading]);

  useEffect(() => {
    if (remoteAuthedRef.current === remoteAuthed) return;
    remoteAuthedRef.current = remoteAuthed;
    void loadProjects();
  }, [remoteAuthed]);

  return {
    currentProject,
    setCurrentProject,
    projects,
    setProjects,
    loading,
    loadProjects,
  };
}

