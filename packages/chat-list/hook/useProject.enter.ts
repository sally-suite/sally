import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import api from '@api/index';
import { IProject } from 'chat-list/types/api/user';

const DEFAULT_PROJECT_ID = 0;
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
    path: '/'
};

const normalizeProjectList = (list: IProject[]): IProject[] => {
    const filtered = list.filter((project) => project.id !== DEFAULT_PROJECT_ID);
    return [DEFAULT_PROJECT, ...filtered];
};

export default function useProject() {
    const { t } = useTranslation(['base']);
    const [currentProject, setCurrentProjectState] = useState<IProject | null>(null);
    const [projects, setProjects] = useState<IProject[]>([]);
    const [loading, setLoading] = useState(false);

    const loadProjects = async () => {
        setLoading(true);
        try {
            const list = await userApi.getProjects(null);
            const verifiedList = list || [];
            const normalizedList = normalizeProjectList(verifiedList);
            setProjects(normalizedList);

            const defaultProject: IProject = {
                ...DEFAULT_PROJECT,
                name: t('common.default_project', 'Default Project'),
            };
            // Enterprise: prefer the server-provided default project so the
            // real sandbox path is reflected locally. Fall back to the
            // hardcoded value if the request fails — the server maps id 0 to
            // the user's sandbox default directory regardless of path.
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
            setCurrentProjectState(defaultProject);
            localStorage.setItem('current_project', JSON.stringify(defaultProject));
            return defaultProject;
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
            localStorage.setItem('current_project', JSON.stringify(project));
        } else {
            localStorage.removeItem('current_project');
        }
    }, []);

    useEffect(() => {
        loadProjects();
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
