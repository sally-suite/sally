import { useEffect, useState } from 'react';
import userApi from '@api/user';
import { IProject } from 'chat-list/types/api/user';

export default function useProject() {
    const [currentProject, setCurrentProjectState] = useState<IProject | null>(null);
    const [projects, setProjects] = useState<IProject[]>([]);
    const [loading, setLoading] = useState(false);

    const loadProjects = async () => {
        setLoading(true);
        try {
            const list = await userApi.getProjects(null);
            const verifiedList = list || [];
            setProjects(verifiedList);
            
            // Try to restore active project from local storage or set the first one
            const saved = localStorage.getItem('current_project');
            if (saved) {
                try {
                    const parsed = JSON.parse(saved) as IProject;
                    // Verify the saved project still exists in the fetched list
                    const exists = verifiedList.find(p => p.id === parsed.id);
                    if (exists) {
                        setCurrentProjectState(exists);
                        return exists;
                    }
                } catch (e) {
                    console.error('Failed to parse current project from localStorage:', e);
                }
            }
            if (verifiedList && verifiedList.length > 0) {
                setCurrentProjectState(verifiedList[0]);
                localStorage.setItem('current_project', JSON.stringify(verifiedList[0]));
                return verifiedList[0];
            } else {
                setCurrentProjectState(null);
                return null;
            }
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
