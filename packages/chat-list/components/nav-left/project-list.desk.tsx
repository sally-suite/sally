import React, { useState, useRef, useCallback } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { Folder, Plus, Loader2, Check, Trash2, FolderOpen, FileText, Cloud, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { withLocalScope } from 'chat-list/service/backend-scope';
import api from '@api/index';
import { useAlert } from 'chat-list/components/ui/use-alert';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "chat-list/components/ui/dialog";
import { Input } from "chat-list/components/ui/input";
import { Label } from "chat-list/components/ui/label";
import { Button } from "chat-list/components/ui/button";
import { applyProjectBackendScope } from 'chat-list/service/backend-scope';
import { isRemoteAuthenticated, isRemoteConfigured } from 'chat-list/local/remote';
import { postRemoteApi } from 'chat-list/utils/remote-fetch';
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
    const [projectName, setProjectName] = useState('');
    const [projectStorage, setProjectStorage] = useState('local');
    const [projectPath, setProjectPath] = useState('');
    const [creatingProject, setCreatingProject] = useState(false);
    const folderInputRef = useRef<HTMLInputElement>(null);

    // Handle native folder selection via Electron IPC
    const handleFolderSelect = async () => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.selectFolder) {
            const folderPath = await electronAPI.selectFolder();
            if (folderPath) {
                setProjectPath(folderPath);
            }
        } else {
            if (folderInputRef.current) {
                folderInputRef.current.click();
            }
        }
    };

    // Fallback handler for webkitdirectory input
    const handleWebkitFolderSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            const firstFile = files[0] as File & { webkitRelativePath?: string };
            if (firstFile.webkitRelativePath) {
                const folderName = firstFile.webkitRelativePath.split('/')[0];
                setProjectPath(folderName);
            }
            if (folderInputRef.current) {
                folderInputRef.current.value = '';
            }
        }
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
            // Switching projects opens the new project's file category panel
            // (same-project clicks toggle it via the toggle_file_panel event).
            if (!filePanelOpen) {
                window.dispatchEvent(new CustomEvent('toggle_file_panel'));
            }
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
                        await postRemoteApi('/api/project/remove_project', { id: proj.id });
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

    const openCreateDialog = (target: 'local' | 'remote') => {
        setCreateTarget(target);
        setProjectName('');
        setProjectPath('');
        setCreateDialogOpen(true);
    };

    const onCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!projectName.trim()) return;

        setCreatingProject(true);
        try {
            if (createTarget === 'remote') {
                if (!isRemoteAuthenticated()) {
                    throw new Error(t('desk.cloud_login_required', 'Sign in to the enterprise server first'));
                }
                const newProject = await postRemoteApi<IProject>('/api/project/add_project', {
                    name: projectName.trim(),
                    description: '',
                });
                const tagged: IProject = { ...newProject, backend: 'remote', storage: 'local' };
                await loadProjects?.();
                if (setCurrentProject) {
                    setCurrentProject(tagged);
                }
                window.dispatchEvent(new CustomEvent('project_changed', { detail: tagged }));
            } else {
                const newProject = await withLocalScope(() => userApi.addProject({
                    name: projectName,
                    description: '',
                    storage: projectStorage,
                    path: projectPath || `/${projectName.replace(/\s+/g, '-').toLowerCase()}`
                }));
                const tagged: IProject = { ...newProject, backend: 'local' };
                await loadProjects?.();
                if (setCurrentProject) {
                    setCurrentProject(tagged);
                }
                window.dispatchEvent(new CustomEvent('project_changed', { detail: tagged }));
            }

            setProjectName('');
            setProjectPath('');
            setCreateDialogOpen(false);
        } catch (error) {
            console.error('Failed to create project:', error);
        } finally {
            setCreatingProject(false);
        }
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

    const renderSection = (title: string, list: IProject[]) => {
        if (!list.length) return null;
        return (
            <div className="flex flex-col gap-0.5">
                <span className="px-2 pt-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                    {title}
                </span>
                {list.map(renderProjectRow)}
            </div>
        );
    };

    return (
        <>
            <div className="flex flex-col gap-1">
                <div className="flex flex-row justify-between items-center px-2">
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-slate-500">
                        {t('common.projects', 'Projects')}
                    </span>
                    <div className="flex items-center gap-0.5">
                        <button
                            onClick={() => openCreateDialog('local')}
                            className="p-0.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                            title={t('desk.create_local_project', 'Create local project')}
                        >
                            <Plus size={13} />
                        </button>
                        {isRemoteAuthenticated() && (
                            <button
                                onClick={() => openCreateDialog('remote')}
                                className="p-0.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                                title={t('desk.create_cloud_project', 'Create cloud project')}
                            >
                                <Cloud size={13} />
                            </button>
                        )}
                    </div>
                </div>
                <div className="flex flex-col gap-0.5 mt-1 max-h-48 overflow-y-auto">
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
                            {renderSection(t('desk.project_section_local', 'Local'), localProjects)}
                            {isRemoteConfigured() &&
                                renderSection(
                                    isRemoteAuthenticated()
                                        ? t('desk.project_section_cloud', 'Cloud')
                                        : t('desk.project_section_cloud_login', 'Cloud (sign in)'),
                                    remoteProjects,
                                )}
                        </>
                    )}
                </div>
            </div>

            {/* Create Project Dialog */}
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>
                            {createTarget === 'remote'
                                ? t('desk.create_cloud_project', 'Create cloud project')
                                : t('common.create_project', 'Create Project')}
                        </DialogTitle>
                        <DialogDescription>
                            {createTarget === 'remote'
                                ? t('desk.create_cloud_project_desc', 'The project sandbox is created on the enterprise server.')
                                : t('common.create_project_desc', 'Add a new project to organize your conversations and file workspace.')}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={onCreateProject} className="space-y-4 py-2">
                        <div className="space-y-1">
                            <Label htmlFor="name" className="text-left block text-sm font-medium text-gray-700">
                                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="name"
                                value={projectName}
                                onChange={(e) => setProjectName(e.target.value)}
                                placeholder={t('common.project_name_placeholder', "My Great Project")}
                                required
                                className="w-full mt-1"
                            />
                        </div>

                        {createTarget === 'local' && (
                            <>
                                <div className="space-y-1">
                                    <Label className="text-left block text-sm font-medium text-gray-700">
                                        {t('common.storage_type', 'Storage Type')}
                                    </Label>
                                    <div className="flex items-center gap-2 p-2.5 rounded-md border bg-gray-50/50 mt-1">
                                        <FolderOpen className="h-4 w-4 text-primary" />
                                        <span className="text-sm font-medium text-gray-700">
                                            {t('common.storage_local', 'Local Folder')}
                                        </span>
                                        <span className="text-[10px] text-gray-400 ml-auto">Desktop</span>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="localPath" className="text-left block text-sm font-medium text-gray-700">
                                        {t('common.storage_path', 'Folder Path')}
                                    </Label>
                                    <div className="flex gap-2 mt-1">
                                        <Input
                                            id="localPath"
                                            value={projectPath}
                                            onChange={(e) => setProjectPath(e.target.value)}
                                            placeholder={t('common.storage_path_placeholder', 'Select or type folder path...')}
                                            className="flex-1"
                                        />
                                        <input
                                            ref={folderInputRef}
                                            type="file"
                                            {...({ webkitdirectory: '', directory: '' } as any)}
                                            className="hidden"
                                            onChange={handleWebkitFolderSelected}
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleFolderSelect}
                                            className="flex-shrink-0"
                                            title={t('common.browse_folder', 'Browse Folder')}
                                        >
                                            <FolderOpen className="h-4 w-4 mr-1" />
                                            {t('common.browse', 'Browse')}
                                        </Button>
                                    </div>
                                    {projectPath && (
                                        <p className="text-[11px] text-gray-400 flex items-center gap-1 mt-1">
                                            <FileText className="h-3 w-3" />
                                            {t('common.folder_selected_hint', 'Files in this folder will be accessible as project files.')}
                                        </p>
                                    )}
                                </div>
                            </>
                        )}

                        <DialogFooter className="pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCreateDialogOpen(false)}
                            >
                                {t('common.cancel', 'Cancel')}
                            </Button>
                            <Button type="submit" disabled={creatingProject}>
                                {creatingProject && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {t('common.create', 'Create')}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}