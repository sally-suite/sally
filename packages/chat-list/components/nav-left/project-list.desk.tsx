import React, { useState, useCallback } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { Folder, Plus, Loader2, Check, Trash2, FolderOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import api from '@api/index';
import { useAlert } from 'chat-list/components/ui/use-alert';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import { applyProjectBackendScope, withLocalScope, withRemoteScope } from 'chat-list/service/backend-scope';
import { isRemoteAuthenticated, isRemoteConfigured } from 'chat-list/local/remote';
import { IProject } from 'chat-list/types/api/user';
import { Badge } from 'chat-list/components/ui/badge';

interface IProjectListProps {
    onOpen?: (open: boolean) => void;
    filePanelOpen?: boolean;
}

export default function ProjectList(props: IProjectListProps) {
    const { onOpen, filePanelOpen } = props;
    const { t } = useTranslation(['base']);
    const {
        currentProject,
        setCurrentProject,
        projects,
        setProjects,
        projectsLoading,
        loadProjects,
    } = useChatState();
    const { showAlert } = useAlert();
    const [deletingKey, setDeletingKey] = useState<string | null>(null);

    // Create Project States
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [createTarget, setCreateTarget] = useState<'local' | 'remote'>('local');

    const openCreateDialog = (target: 'local' | 'remote') => {
        setCreateTarget(target);
        setCreateDialogOpen(true);
    };

    const handleCreateProject = async ({ name, path }: { name: string; path?: string }) => {
        if (createTarget === 'remote') {
            const newProject = await withRemoteScope(() => userApi.addProject({
                name,
                description: '',
            }));
            return { ...newProject, backend: 'remote' as const, storage: 'local' as const };
        }
        const newProject = await withLocalScope(() => userApi.addProject({
            name,
            description: '',
            storage: 'local',
            path: path || `/${name.replace(/\s+/g, '-').toLowerCase()}`,
        }));
        return { ...newProject, backend: 'local' as const };
    };

    const handleProjectCreated = async (tagged: IProject) => {
        await loadProjects?.();
        if (setCurrentProject) {
            setCurrentProject(tagged);
        }
        window.dispatchEvent(new CustomEvent('project_changed', { detail: tagged }));
    };

    const projectKey = (proj: IProject) => `${proj.backend || 'local'}:${proj.id}`;

    const selectProject = async (proj: IProject) => {
        // 已是当前项目时，单击不再切换文件面板（面板开合由行内 hover 按钮控制）
        const isSameProject =
            currentProject?.id === proj.id &&
            (currentProject?.backend || 'local') === (proj.backend || 'local');
        let resolved = proj;
        applyProjectBackendScope(proj);
        if (proj.id === 0 && !proj.path) {
            try {
                const res = await withLocalScope(() => api.fileProjectPath({ projectId: 0 }));
                resolved = { ...proj, path: res?.path ?? '' };
            } catch {
                /* ignore */
            }
        }
        if (setCurrentProject) {
            setCurrentProject(resolved);
        }
        if (!isSameProject) {
            window.dispatchEvent(new CustomEvent('project_changed', { detail: resolved }));
            // File panel open/closed state is preserved (chat-page listens to project_changed).
        } else {
            // Clicking the already-active project toggles its file panel.
            window.dispatchEvent(new CustomEvent('toggle_file_panel'));
        }
        if (onOpen) {
            onOpen(false);
        }
    };

    const DEFAULT_PROJECT_BASE = {
        id: 0,
        name: t('common.default_project', 'Default Project'),
        email: '',
        storage: 'local',
        path: ''
    };

    /**
     * Fetch the real filesystem path for the default project from the backend.
     */
    const fetchDefaultProjectPath = useCallback(async (): Promise<string> => {
        try {
            const res = await withLocalScope(() => api.fileProjectPath({ projectId: 0 }));
            return res?.path ?? '';
        } catch {
            return '';
        }
    }, []);

    const normalizeProjectList = (list: any[]) => {
        const filtered = (list || []).filter((project: any) => project.id !== 0);
        return [{ ...DEFAULT_PROJECT_BASE }, ...filtered];
    };

    const onDeleteProject = (proj: IProject, e: React.MouseEvent) => {
        e.stopPropagation();
        showAlert({
            title: t('common.confirm_remove_project_title', 'Remove Project'),
            description: t('common.confirm_remove_project', 'Are you sure you want to remove this project?'),
            confirmText: t('common.remove', 'Remove'),
            cancelText: t('common.cancel', 'Cancel'),
            onConfirm: async () => {
                const key = projectKey(proj);
                setDeletingKey(key);
                try {
                    if (proj.backend === 'remote') {
                        // 云端删除走统一 @api 配置，强制远端作用域，防止误删本地同 id 项目
                        await withRemoteScope(() => userApi.removeProject(proj.id));
                    } else {
                        // 本地删除强制本地作用域，防止误删云端同 id 项目
                        await withLocalScope(() => userApi.removeProject(proj.id));
                    }
                    await loadProjects?.();
                } catch (error) {
                    console.error('Failed to delete project:', error);
                } finally {
                    setDeletingKey(null);
                }
            }
        });
    };

    const projList = (projects || []) as IProject[];
    const localProjects = projList.filter((p) => (p.backend || 'local') === 'local');
    const remoteProjects = projList.filter((p) => p.backend === 'remote');

    const renderProjectRow = (proj: IProject) => {
        const isActive =
            currentProject?.id === proj.id &&
            (currentProject?.backend || 'local') === (proj.backend || 'local');
        const isDeleting = deletingKey === projectKey(proj);
        const itemName = proj.name;
        return (
                                <div
                                    key={projectKey(proj)}
                                    onClick={() => selectProject(proj)}
                                    className={cn(
                                        "group flex flex-row items-center gap-2.5 w-full px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-all duration-150",
                                        isActive
                                            ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-slate-950 dark:text-slate-100"
                                            : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                    )}
                                >
                                    {isActive && filePanelOpen ? (
                                        <FolderOpen
                                            size={14}
                                            className="text-primary"
                                        />
                                    ) : (
                                        <Folder
                                            size={14}
                                            className={cn(isActive ? "text-primary" : "text-gray-400 dark:text-slate-500")}
                                        />
                                    )}
                                    <span className="truncate flex-1">{itemName}</span>
                                    {proj.backend === 'remote' && proj.shared && (
                                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                                            {t('desk.shared', 'Shared')}
                                        </Badge>
                                    )}
                                    <div className="flex flex-row items-center gap-0.5 flex-shrink-0">
                                        {isActive && (
                                            <>
                                                <Check size={12} className="text-primary group-hover:hidden" />
                                                {/* Persistent arrow toggle: click expands/collapses the
                                                    project's file category panel. Right arrow = collapsed,
                                                    left arrow = expanded. */}
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        window.dispatchEvent(new CustomEvent('toggle_file_panel'));
                                                    }}
                                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-primary dark:hover:text-primary transition-all"
                                                    title={filePanelOpen
                                                        ? t('desk.collapse_files', 'Collapse files')
                                                        : t('desk.open_files', 'Open files')}
                                                >
                                                    {filePanelOpen
                                                        ? <ChevronLeft size={12} />
                                                        : <ChevronRight size={12} />}
                                                </button>
                                            </>
                                        )}
                                        {proj.id !== 0 && (
                                            <button
                                                onClick={(e) => onDeleteProject(proj, e)}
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
        );
    };

    const renderSection = (
        title: string,
        list: IProject[],
        options?: { createTarget?: 'local' | 'remote'; showCreate?: boolean },
    ) => {
        if (!list.length) return null;
        const showCreate = options?.showCreate && options?.createTarget;
        return (
            <div className="flex flex-col gap-0.5">
                <div className="flex flex-row items-center justify-between gap-1 px-2 pt-1">
                    <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                        {title}
                    </span>
                    {showCreate && (
                        <button
                            type="button"
                            onClick={() => openCreateDialog(options!.createTarget!)}
                            className="p-0.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                            title={
                                options!.createTarget === 'remote'
                                    ? t('desk.create_cloud_project', 'Create cloud project')
                                    : t('desk.create_local_project', 'Create local project')
                            }
                        >
                            <Plus size={12} />
                        </button>
                    )}
                </div>
                {list.map(renderProjectRow)}
            </div>
        );
    };

    return (
        <>
            <div className="flex flex-col gap-1">
                <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-slate-500">
                    {t('common.projects', 'Projects')}
                </span>
                <div className="flex flex-col gap-0.5 mt-1">
                    {projectsLoading ? (
                        <div className="flex items-center justify-center py-4">
                            <Loader2 className="animate-spin h-4 w-4 text-gray-400 dark:text-slate-500" />
                        </div>
                    ) : projList.length === 0 ? (
                        <span className="px-2 py-2 text-xs text-gray-400 italic dark:text-slate-500">
                            {t('common.no_projects', 'No projects')}
                        </span>
                    ) : (
                        <>
                            {renderSection(t('desk.project_section_local', 'Local'), localProjects, {
                                createTarget: 'local',
                                showCreate: true,
                            })}
                            {isRemoteConfigured() &&
                                renderSection(
                                    isRemoteAuthenticated()
                                        ? t('desk.project_section_cloud', 'Cloud')
                                        : t('desk.project_section_cloud_login', 'Cloud (sign in)'),
                                    remoteProjects,
                                    {
                                        createTarget: 'remote',
                                        showCreate: isRemoteAuthenticated(),
                                    },
                                )}
                        </>
                    )}
                </div>
            </div>

            {/* Create Project Dialog */}
            <CreateProjectDialog
                open={createDialogOpen}
                onOpenChange={setCreateDialogOpen}
                variant={createTarget === 'remote' ? 'sandbox' : 'folder'}
                createProject={handleCreateProject}
                onCreated={handleProjectCreated}
                createDisabled={createTarget === 'remote' && !isRemoteAuthenticated()}
                disabledHint={createTarget === 'remote' && !isRemoteAuthenticated()
                    ? t('desk.cloud_login_required', 'Sign in to the enterprise server first')
                    : undefined}
            />
        </>
    );
}
