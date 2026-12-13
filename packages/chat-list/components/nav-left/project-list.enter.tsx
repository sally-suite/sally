import React, { useState, useCallback, useEffect } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { Folder, Plus, Loader2, Check, Trash2, FolderOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import api from '@api/index';
import { IProject } from 'chat-list/types/api/user';
import { useAlert } from 'chat-list/components/ui/use-alert';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import { useLocation, useNavigate } from 'react-router-dom';
import { isProjectLibraryPath } from 'chat-list/utils/chat-project-path';
import { sidebarProjectHomePath } from 'chat-list/utils/sidebar-project-path';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { resolveTargetLibraryPath } from 'chat-list/project-sources/switch-library-path';
import ProjectSourceNav from './project-source-nav';
import { sameProject } from 'chat-list/components/composer-context-bar/composer-tab/same-project';

interface IProjectListProps {
    onOpen?: (open: boolean) => void;
}

/** Enterprise sidebar project list — create project on server sandbox only (no client folder). */
export default function ProjectList(props: IProjectListProps) {
    const { onOpen } = props;
    const location = useLocation();
    const libraryPathActive = isProjectLibraryPath(location.pathname);
    const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
    const { t } = useTranslation(['base']);
    const {
        currentProject,
        setCurrentProject,
        projects,
        setProjects,
        projectsLoading,
    } = useChatState();

    useEffect(() => {
        if (!currentProject || !libraryPathActive) return;
        const key = `${currentProject.backend || 'local'}:${currentProject.sourceId || ''}:${currentProject.id}`;
        setExpandedKeys((prev) => new Set(prev).add(key));
    }, [currentProject, libraryPathActive]);
    const { showAlert } = useAlert();
    const navigate = useNavigate();
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const [createDialogOpen, setCreateDialogOpen] = useState(false);

    const handleCreateProject = async ({ name }: { name: string }) => {
        // Enterprise: storage path is decided by the server sandbox,
        // no path is sent from the client.
        return userApi.addProject({
            name,
            description: '',
            storage: 'local',
        });
    };

    const handleProjectCreated = async (newProject: IProject) => {
        const list = await userApi.getProjects();
        const normalizedList = normalizeProjectList(list);
        if (setProjects) {
            setProjects(normalizedList);
        }

        if (setCurrentProject) {
            setCurrentProject(newProject);
        }
        window.dispatchEvent(new CustomEvent('project_changed', { detail: newProject }));
        navigate(sidebarProjectHomePath(newProject), { replace: true });
    };

    const selectProject = async (proj: any) => {
        const isSameProject = sameProject(currentProject, proj);
        let resolved = proj;
        if (proj.id === 0 && !proj.path) {
            const realPath = await fetchDefaultProjectPath();
            resolved = { ...proj, path: realPath };
        }
        const home = sidebarProjectHomePath(resolved);
        const target = isSameProject
            ? home
            : resolveTargetLibraryPath(
                location.pathname,
                home,
                projectRefFromProject(currentProject || undefined),
                projectRefFromProject(resolved),
            );
        setExpandedKeys((prev) => new Set(prev).add(`${resolved.backend || 'local'}:${resolved.sourceId || ''}:${resolved.id}`));
        if (setCurrentProject) {
            setCurrentProject(resolved);
        }
        window.dispatchEvent(new CustomEvent('project_changed', { detail: resolved }));
        navigate(target);
        onOpen?.(false);
    };

    const DEFAULT_PROJECT_BASE = {
        id: 0,
        name: t('common.default_project', 'Default Project'),
        email: '',
        storage: 'local',
        path: '',
    };

    const fetchDefaultProjectPath = useCallback(async (): Promise<string> => {
        try {
            const res = await api.fileProjectPath({ projectId: 0 });
            return res?.path ?? '';
        } catch {
            return '';
        }
    }, []);

    const normalizeProjectList = (list: any[]) => {
        const filtered = (list || []).filter((project: any) => project.id !== 0);
        return [{ ...DEFAULT_PROJECT_BASE }, ...filtered];
    };

    const onDeleteProject = (id: number, e: React.MouseEvent) => {
        e.stopPropagation();
        showAlert({
            title: t('common.confirm_remove_project_title', 'Remove Project'),
            description: t('common.confirm_remove_project', 'Are you sure you want to remove this project?'),
            confirmText: t('common.remove', 'Remove'),
            cancelText: t('common.cancel', 'Cancel'),
            onConfirm: async () => {
                setDeletingId(id);
                try {
                    await userApi.removeProject(id);
                    const list = await userApi.getProjects();
                    const normalizedList = normalizeProjectList(list);
                    if (setProjects) {
                        setProjects(normalizedList);
                    }

                    const removed = projList.find((p) => p.id === id);
                    if (removed && sameProject(currentProject, removed)) {
                        if (normalizedList.length > 0 && setCurrentProject) {
                            let target = normalizedList[0];
                            if (target.id === 0 && !target.path) {
                                const realPath = await fetchDefaultProjectPath();
                                target = { ...target, path: realPath };
                            }
                            setCurrentProject(target);
                            window.dispatchEvent(new CustomEvent('project_changed', { detail: target }));
                            navigate(sidebarProjectHomePath(target), { replace: true });
                        }
                    }
                } catch (error) {
                    console.error('Failed to delete project:', error);
                } finally {
                    setDeletingId(null);
                }
            },
        });
    };

    const projList = projects || [];

    return (
        <>
            <div className="flex flex-col gap-1">
                <div className="flex flex-row justify-between items-center px-2">
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-muted-foreground">
                        {t('common.projects', 'Projects')}
                    </span>
                    <button
                        onClick={() => setCreateDialogOpen(true)}
                        className="p-0.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                        title={t('common.create_project', 'Create Project')}
                    >
                        <Plus size={13} />
                    </button>
                </div>
                {/* No inner max-height; nav-left outer scroller handles overflow */}
                <div className="flex flex-col gap-0.5 mt-1">
                    {projectsLoading ? (
                        <div className="flex items-center justify-center py-4">
                            <Loader2 className="animate-spin h-4 w-4 text-gray-400 dark:text-muted-foreground" />
                        </div>
                    ) : projList.length === 0 ? (
                        <span className="px-2 py-2 text-xs text-gray-400 italic dark:text-muted-foreground">
                            {t('common.no_projects', 'No projects')}
                        </span>
                    ) : (
                        projList.map((proj) => {
                            const isActive = sameProject(currentProject, proj);
                            const isDeleting = deletingId === proj.id;
                            const itemName =
                                proj.id === 0 ? t('common.default_project', 'Default Project') : proj.name;
                            const rowKey = `${proj.backend || 'local'}:${proj.sourceId || ''}:${proj.id}`;
                            const expanded = isActive && expandedKeys.has(rowKey);
                            return (
                                <div key={rowKey} className="flex flex-col gap-0.5">
                                    <div
                                        onClick={() => selectProject(proj)}
                                        className={cn(
                                            'group flex flex-row items-center gap-2.5 w-full px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-all duration-150',
                                            isActive
                                                ? 'bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground'
                                                : 'text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground',
                                        )}
                                    >
                                        {isActive && libraryPathActive ? (
                                            <FolderOpen size={14} className="text-primary" />
                                        ) : (
                                            <Folder
                                                size={14}
                                                className={cn(isActive ? 'text-primary' : 'text-gray-400 dark:text-muted-foreground')}
                                            />
                                        )}
                                        <span className="truncate flex-1">{itemName}</span>
                                        <div className="flex flex-row items-center gap-0.5 flex-shrink-0">
                                            {isActive && <Check size={12} className="text-primary group-hover:hidden" />}
                                            {isActive && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setExpandedKeys((prev) => {
                                                            const next = new Set(prev);
                                                            if (next.has(rowKey)) next.delete(rowKey);
                                                            else next.add(rowKey);
                                                            return next;
                                                        });
                                                    }}
                                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400"
                                                >
                                                    {expanded ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
                                                </button>
                                            )}
                                            {proj.id !== 0 && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => onDeleteProject(proj.id, e)}
                                                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-50 hover:text-red-500 transition-all dark:hover:bg-red-950/40"
                                                    disabled={isDeleting}
                                                    title={t('common.remove', 'Remove')}
                                                >
                                                    {isDeleting ? (
                                                        <Loader2 className="animate-spin h-3 w-3" />
                                                    ) : (
                                                        <Trash2 size={11} />
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    {isActive && (
                                        <ProjectSourceNav
                                            project={proj}
                                            expanded={expanded}
                                            onOpen={onOpen}
                                        />
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            <CreateProjectDialog
                open={createDialogOpen}
                onOpenChange={setCreateDialogOpen}
                variant="sandbox"
                createProject={handleCreateProject}
                onCreated={handleProjectCreated}
            />
        </>
    );
}
