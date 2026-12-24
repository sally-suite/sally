import React, { useState, useRef, useCallback } from 'react';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { Folder, Plus, Loader2, Check, Trash2, FolderOpen, FileText } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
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
import { useLocation } from 'react-router-dom';

interface IProjectListProps {
    onOpen?: (open: boolean) => void;
}

export default function ProjectList(props: IProjectListProps) {
    const { onOpen } = props;
    const location = useLocation();
    const filesActive = location.pathname === '/files';
    const { t } = useTranslation(['base']);
    const currentProject = useProjectStore((s) => s.currentProject);
    // 切换项目必须走 chatActions（context 中 useProject 的包装版）：
    // 会同步 localStorage.current_project 与 backend scope，否则文件服务仍读旧项目
    const setCurrentProject = chatActions.setCurrentProject;
    const projects = useProjectStore((s) => s.projects);
    const setProjects = useProjectStore((s) => s.setProjects);
    const projectsLoading = useProjectStore((s) => s.projectsLoading);
    const { showAlert } = useAlert();
    const [deletingId, setDeletingId] = useState<number | null>(null);

    // Create Project States
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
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

    const selectProject = async (proj: any) => {
        let resolved = proj;
        // When selecting the default project, fetch its real filesystem path
        // since it may not have come with one from the projects list.
        if (proj.id === 0 && !proj.path) {
            const realPath = await fetchDefaultProjectPath();
            resolved = { ...proj, path: realPath };
        }
        if (setCurrentProject) {
            setCurrentProject(resolved);
        }
        window.dispatchEvent(new CustomEvent('project_changed', { detail: resolved }));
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

                    // If active project was deleted, select another one
                    if (currentProject && currentProject.id === id) {
                        if (normalizedList.length > 0 && setCurrentProject) {
                            let target = normalizedList[0];
                            // If auto-selecting default project, fetch its real path
                            if (target.id === 0 && !target.path) {
                                const realPath = await fetchDefaultProjectPath();
                                target = { ...target, path: realPath };
                            }
                            setCurrentProject(target);
                            window.dispatchEvent(new CustomEvent('project_changed', { detail: target }));
                        }
                    }
                } catch (error) {
                    console.error('Failed to delete project:', error);
                } finally {
                    setDeletingId(null);
                }
            }
        });
    };

    const onCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!projectName.trim()) return;

        setCreatingProject(true);
        try {
            const newProject = await userApi.addProject({
                name: projectName,
                description: '',
                storage: projectStorage,
                path: projectPath || `/${projectName.replace(/\s+/g, '-').toLowerCase()}`
            });

            // Reload projects
            const list = await userApi.getProjects();
            const normalizedList = normalizeProjectList(list);
            if (setProjects) {
                setProjects(normalizedList);
            }

            // Set active
            if (setCurrentProject) {
                setCurrentProject(newProject);
            }
            window.dispatchEvent(new CustomEvent('project_changed', { detail: newProject }));

            // Reset form
            setProjectName('');
            setProjectPath('');
            setCreateDialogOpen(false);
        } catch (error) {
            console.error('Failed to create project:', error);
        } finally {
            setCreatingProject(false);
        }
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
                <div className="flex flex-col gap-0.5 mt-1 max-h-36 overflow-y-auto">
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
                            const isActive = currentProject?.id === proj.id;
                            const isDeleting = deletingId === proj.id;
                            const itemName = proj.id === 0
                                ? t('common.default_project', 'Default Project')
                                : proj.name;
                            return (
                                <div
                                    key={proj.id}
                                    onClick={() => selectProject(proj)}
                                    className={cn(
                                        "group flex flex-row items-center gap-2.5 w-full px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-all duration-150",
                                        isActive
                                            ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground"
                                            : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                                    )}
                                >
                                    {isActive && filesActive ? (
                                        <FolderOpen
                                            size={14}
                                            className="text-primary"
                                        />
                                    ) : (
                                        <Folder
                                            size={14}
                                            className={cn(isActive ? "text-primary" : "text-gray-400 dark:text-muted-foreground")}
                                        />
                                    )}
                                    <span className="truncate flex-1">{itemName}</span>
                                    <div className="flex flex-row items-center gap-0.5 flex-shrink-0">
                                        {isActive && (
                                            <Check size={12} className="text-primary" />
                                        )}
                                        {proj.id !== 0 && (
                                            <button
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
                            );
                        })
                    )}
                </div>
            </div>

            {/* Create Project Dialog */}
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{t('common.create_project', 'Create Project')}</DialogTitle>
                        <DialogDescription>
                            {t('common.create_project_desc', 'Add a new project to organize your conversations and file workspace.')}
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

                        {/* Local Storage Configuration */}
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