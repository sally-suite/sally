import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import api from '@api/index';
import { IProject } from 'chat-list/types/api/user';
import { DEFAULT_CHAT_PROJECT_ID } from 'chat-list/utils/chat-project-path';
import {
    applyProjectRelayScope,
    isRelayDevicePaired,
    restoreRelayScopeFromStorage,
} from 'chat-list/service/relay-scope';
import { useProjectState } from 'chat-list/store/chat-adapter';

const DEFAULT_PROJECT_ID = DEFAULT_CHAT_PROJECT_ID;
// Enterprise: the default project is stored on the server (per-user sandbox
// at {DATA_DIR}/workspaces/{user}/default). storage must be 'local' so that
// getProjectFileService() routes file operations to the server instead of
// IndexedDB.
const DEFAULT_PROJECT: IProject = {
    id: DEFAULT_PROJECT_ID,
    name: 'Default Project',
    description: 'Default workspace for file uploads and documents',
    email: '',
    storage: 'local',
    path: '/',
    isDefault: true,
};

/** Enter relies on ChatProvider to trigger the initial fetch after isAuthenticated. */
export const PROJECT_LIST_LOAD_ON_CHAT_AUTH = true;

const normalizeProjectList = (list: IProject[]): IProject[] => {
    const filtered = list.filter((project) => project.id !== DEFAULT_PROJECT_ID);
    return [DEFAULT_PROJECT, ...filtered];
};

export default function useProject() {
    const { t } = useTranslation(['base']);
    const { currentProject, setCurrentProject: setCurrentProjectState, projects, setProjects, projectsLoading: loading, setProjectsLoading: setLoading } = useProjectState();
    const reqIdRef = useRef(0);
    const isLatestReq = (reqId: number) => reqId === reqIdRef.current;

    const loadProjects = async () => {
        const reqId = ++reqIdRef.current;
        setLoading(true);
        try {
            const list = await userApi.getProjects(null);
            const verifiedList = list || [];
            const normalizedList = normalizeProjectList(verifiedList);

            const defaultProject: IProject = {
                ...DEFAULT_PROJECT,
                name: t('common.default_project', 'Default Project'),
            };
            try {
                const remote: any = await (api as any).getDefaultProject();
                const remoteProject = remote?.data || remote;
                if (remoteProject && remoteProject.storage) {
                    Object.assign(defaultProject, {
                        storage: remoteProject.storage || defaultProject.storage,
                        path: remoteProject.path || defaultProject.path,
                    });
                }
            } catch {
                // Keep hardcoded defaults — server resolves the sandbox itself.
            }

            let merged = normalizedList.map((p) =>
                p.id === DEFAULT_PROJECT_ID ? { ...defaultProject, ...p, name: defaultProject.name } : p,
            );

            const defaultRow = merged.find((p) => p.id === DEFAULT_PROJECT_ID);
            if (defaultRow && !defaultRow.path) {
                try {
                    const res = await api.fileProjectPath({ projectId: 0 });
                    merged = merged.map((p) =>
                        p.id === DEFAULT_PROJECT_ID ? { ...p, path: res?.path ?? '' } : p,
                    );
                } catch {
                    /* server resolves sandbox */
                }
            }

            // Stale desktop project: if the device is unpaired on list refresh, clear localStorage and relay scope.
            try {
                const savedRaw = localStorage.getItem('current_project');
                if (savedRaw) {
                    const saved = JSON.parse(savedRaw) as IProject;
                    if (saved?.backend === 'desktop') {
                        const paired = await isRelayDevicePaired(saved.deviceId);
                        if (paired === false && isLatestReq(reqId)) {
                            localStorage.removeItem('current_project');
                            applyProjectRelayScope(null);
                        }
                    }
                }
            } catch { /* ignore */ }

            if (!isLatestReq(reqId)) return;
            setProjects(merged);

            // Active project is driven by router pathname + ProjectUrlSync (desk pattern).
            return merged[0] || null;
        } catch (error) {
            console.error('Failed to load projects:', error);
            return null;
        } finally {
            if (isLatestReq(reqId)) setLoading(false);
        }
    };

    const setCurrentProject = useCallback((project: IProject | null) => {
        // No reqId bump here: an in-flight loadProjects would become "stale"
        // and skip its own setLoading(false) in `finally`, leaving the project
        // list stuck on Loading (e.g. when deep-linking to /#/p/:id and the
        // URL sync picks the project before the list request finishes).
        setCurrentProjectState(project);
        applyProjectRelayScope(project);
        if (project) {
            localStorage.setItem('current_project', JSON.stringify(project));
        } else {
            localStorage.removeItem('current_project');
        }
    }, []);

    // Initial load is triggered from ChatProvider after auth (chatContext.enter).

    useEffect(() => {
        restoreRelayScopeFromStorage();
    }, []);

    return {
        currentProject,
        setCurrentProject,
        projects,
        setProjects,
        loading,
        loadProjects,
    };
}