import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { IProject } from 'chat-list/types/api/user';
import { useProjectState } from 'chat-list/store/chat-adapter';

export const PROJECT_LIST_LOAD_ON_CHAT_AUTH = true;

const DEFAULT_PROJECT_ID = 0;
const DEFAULT_PROJECT: IProject = {
    id: DEFAULT_PROJECT_ID,
    name: 'Default Project',
    description: 'Default workspace for file uploads and documents',
    email: '',
    storage: 'indexeddb',
    path: '/'
};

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
            if (!isLatestReq(reqId)) return;
            setProjects(normalizedList);

            // Preserve the user's selected project instead of forcing default.
            const savedRaw = localStorage.getItem('current_project');
            let selected: IProject = {
                ...DEFAULT_PROJECT,
                name: t('common.default_project', 'Default Project'),
            };
            if (savedRaw) {
                try {
                    const saved = JSON.parse(savedRaw) as IProject;
                    const match = normalizedList.find((p) => p.id === saved.id);
                    if (match) selected = { ...match, ...saved };
                } catch {
                    /* ignore */
                }
            }

            if (!isLatestReq(reqId)) return;
            setCurrentProjectState(selected);
            localStorage.setItem('current_project', JSON.stringify(selected));
            return selected;
        } catch (error) {
            console.error('Failed to load projects:', error);
            return null;
        } finally {
            if (isLatestReq(reqId)) setLoading(false);
        }
    };

    const setCurrentProject = (project: IProject | null) => {
        reqIdRef.current++;
        setCurrentProjectState(project);
        if (project) {
            localStorage.setItem('current_project', JSON.stringify(project));
        } else {
            localStorage.removeItem('current_project');
        }
    };

    useEffect(() => {
        void loadProjects();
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
