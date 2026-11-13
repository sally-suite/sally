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
} from 'chat-list/service/backend-scope';
import { isRemoteConfigured, isRemoteAuthenticated } from 'chat-list/local/remote';

const DEFAULT_PROJECT_ID = 0;

function tagLocalProjects(list: IProject[]): IProject[] {
  return (list || []).map((p) => ({ ...p, backend: 'local' }));
}

function tagRemoteProjects(list: IProject[]): IProject[] {
  return (list || []).map((p) => ({ ...p, backend: 'remote' }));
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

async function buildMergedList(localList: IProject[], remoteList: IProject[], t: any): Promise<IProject[]> {
  const localDefault: IProject = { ...makeDefaultLocal() };
  const localNonDefault = (localList || []).filter((p) => p.id !== DEFAULT_PROJECT_ID);
  const remoteNonDefault = (remoteList || []).filter((p) => p.id !== DEFAULT_PROJECT_ID);

  const merged: IProject[] = [localDefault, ...tagLocalProjects(localNonDefault)];

  if (isRemoteConfigured()) {
    const remoteDefault: IProject = {
      ...makeDefaultRemote(),
      name: t('desk.project_default_remote', 'Default Project (Cloud)'),
      ...(remoteList.find((p) => p.id === DEFAULT_PROJECT_ID) || {}),
      id: DEFAULT_PROJECT_ID,
      backend: 'remote',
    };
    merged.push(remoteDefault, ...tagRemoteProjects(remoteNonDefault));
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

      let remoteList: IProject[] = [];
      if (isRemoteAuthenticated()) {
        try {
          // 走统一的 @api 配置（request.desk.ts 会按 scope 路由），强制远端作用域
          const rows = (await withRemoteScope(() => userApi.getProjects())) || [];
          remoteList = tagRemoteProjects(rows);
        } catch (e) {
          console.warn('Failed to load remote projects', e);
        }
      }

      const merged = await buildMergedList(localList, remoteList, t);
      setProjects(merged);

      const savedRaw = localStorage.getItem('current_project');
      let selected: IProject = merged[0] || makeDefaultLocal();
      if (savedRaw) {
        try {
          const saved = JSON.parse(savedRaw) as IProject;
          const match = merged.find(
            (p) => p.id === saved.id && (p.backend || 'local') === (saved.backend || 'local'),
          );
          if (match) {
            selected = { ...match, ...saved, backend: match.backend };
          } else {
            // TEMP DIAGNOSTIC: who reverts the active project to default?
            console.warn('[useProject] saved project not found in merged list, reverting to default',
              { saved, mergedIds: merged.map((p) => `${p.backend || 'local'}:${p.id}`) });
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
    // TEMP DIAGNOSTIC: trace every active-project change (id + caller stack)
    console.log('[useProject] setCurrentProject', project ? `${project.backend || 'local'}:${project.id}` : 'null',
      new Error('stack').stack?.split('\n').slice(2, 5).join(' | '));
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

