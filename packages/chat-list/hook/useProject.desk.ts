import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import api from '@api/index';
import { IProject } from 'chat-list/types/api/user';

const DEFAULT_PROJECT_ID = 0;
const DEFAULT_PROJECT: IProject = {
    id: DEFAULT_PROJECT_ID,
    name: 'Default Project',
    description: 'Default workspace for file uploads and documents',
    email: '',
    storage: 'local',       // desktop version uses local filesystem
    path: ''                // filled after backend resolves
};

const normalizeProjectList = (list: IProject[]): IProject[] => {
    const filtered = list.filter((project) => project.id !== DEFAULT_PROJECT_ID);
    return [DEFAULT_PROJECT, ...filtered];
};

/**
 * Fetch the real filesystem path for a project from the backend.
 * For project id === 0 (Default Project), the backend returns ~/.Sally/data/.
 */
async function fetchProjectPath(projectId: number): Promise<string> {
    try {
        const res = await api.fileProjectPath({ projectId });
        return res?.path ?? '';
    } catch (error) {
        console.error('Failed to fetch project path:', error);
        return '';
    }
}

export default function useProject() {
    const { t } = useTranslation(['base']);
    const [currentProject, setCurrentProjectState] = useState<IProject | null>(null);
    const [projects, setProjects] = useState<IProject[]>([]);
    const [loading, setLoading] = useState(false);

    const loadProjects = async () => {
        setLoading(true);
        try {
            const list = await userApi.getProjects();
            const verifiedList = list || [];
            const normalizedList = normalizeProjectList(verifiedList);
            setProjects(normalizedList);

            // Fetch real filesystem path from the backend
            const realPath = await fetchProjectPath(DEFAULT_PROJECT_ID);

            const defaultProject: IProject = {
                ...DEFAULT_PROJECT,
                name: t('common.default_project', 'Default Project'),
                path: realPath,
            };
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

    const setCurrentProject = (project: IProject | null) => {
        setCurrentProjectState(project);
        if (project) {
            localStorage.setItem('current_project', JSON.stringify(project));
        } else {
            localStorage.removeItem('current_project');
        }
    };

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
