import React, { useState, useCallback } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { Folder, Plus, Loader2, Check, Trash2, FolderOpen } from 'lucide-react';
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
} from 'chat-list/components/ui/dialog';
import { Input } from 'chat-list/components/ui/input';
import { Label } from 'chat-list/components/ui/label';
import { Button } from 'chat-list/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { chatHomePath } from 'chat-list/utils/chat-project-path.enter';

interface IProjectListProps {
    onOpen?: (open: boolean) => void;
    filePanelOpen?: boolean;
}

/** Enterprise sidebar project list — create project on server sandbox only (no client folder). */
export default function ProjectList(props: IProjectListProps) {
    const { onOpen, filePanelOpen } = props;
    const { t } = useTranslation(['base']);
    const {
        currentProject,
        setCurrentProject,
        projects,
        setProjects,
        projectsLoading,
    } = useChatState();
    const { showAlert } = useAlert();
    const navigate = useNavigate();
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [projectName, setProjectName] = useState('');
    const [creatingProject, setCreatingProject] = useState(false);

    const selectProject = async (proj: any) => {
        let resolved = proj;
        if (proj.id === 0 && !proj.path) {
            const realPath = await fetchDefaultProjectPath();
            resolved = { ...proj, path: realPath };
        }
        if (setCurrentProject) {
            setCurrentProject(resolved);
        }
        window.dispatchEvent(new CustomEvent('project_changed', { detail: resolved }));
        navigate(chatHomePath(resolved.id), { replace: true });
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

                    if (currentProject && currentProject.id === id) {
                        if (normalizedList.length > 0 && setCurrentProject) {
                            let target = normalizedList[0];
                            if (target.id === 0 && !target.path) {
                                const realPath = await fetchDefaultProjectPath();
                                target = { ...target, path: realPath };
                            }
                            setCurrentProject(target);
                            window.dispatchEvent(new CustomEvent('project_changed', { detail: target }));
                            navigate(chatHomePath(target.id), { replace: true });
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

    const onCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!projectName.trim()) return;

        setCreatingProject(true);
        try {
            const newProject = await userApi.addProject({
                name: projectName.trim(),
                description: '',
                storage: 'local',
            });

            const list = await userApi.getProjects();
            const normalizedList = normalizeProjectList(list);
            if (setProjects) {
                setProjects(normalizedList);
            }

            if (setCurrentProject) {
                setCurrentProject(newProject);
            }
            window.dispatchEvent(new CustomEvent('project_changed', { detail: newProject }));
            navigate(chatHomePath(newProject.id), { replace: true });

            setProjectName('');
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
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-slate-500">
                        {t('common.projects', 'Projects')}
                    </span>
                    <button
                        onClick={() => setCreateDialogOpen(true)}
                        className="p-0.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                        title={t('common.create_project', 'Create Project')}
                    >
                        <Plus size={13} />
                    </button>
                </div>
                <div className="flex flex-col gap-0.5 mt-1 max-h-36 overflow-y-auto">
                    {projectsLoading ? (
                        <div className="flex items-center justify-center py-4">
                            <Loader2 className="animate-spin h-4 w-4 text-gray-400 dark:text-slate-500" />
                        </div>
                    ) : projList.length === 0 ? (
                        <span className="px-2 py-2 text-xs text-gray-400 italic dark:text-slate-500">
                            {t('common.no_projects', 'No projects')}
                        </span>
                    ) : (
                        projList.map((proj) => {
                            const isActive = currentProject?.id === proj.id;
                            const isDeleting = deletingId === proj.id;
                            const itemName =
                                proj.id === 0 ? t('common.default_project', 'Default Project') : proj.name;
                            return (
                                <div
                                    key={proj.id}
                                    onClick={() => selectProject(proj)}
                                    className={cn(
                                        'group flex flex-row items-center gap-2.5 w-full px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-all duration-150',
                                        isActive
                                            ? 'bg-gray-200/70 text-gray-900 font-medium dark:bg-slate-950 dark:text-slate-100'
                                            : 'text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                                    )}
                                >
                                    {isActive && filePanelOpen ? (
                                        <FolderOpen size={14} className="text-primary" />
                                    ) : (
                                        <Folder
                                            size={14}
                                            className={cn(isActive ? 'text-primary' : 'text-gray-400 dark:text-slate-500')}
                                        />
                                    )}
                                    <span className="truncate flex-1">{itemName}</span>
                                    <div className="flex flex-row items-center gap-0.5 flex-shrink-0">
                                        {isActive && <Check size={12} className="text-primary" />}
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

            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{t('common.create_project', 'Create Project')}</DialogTitle>
                        <DialogDescription>
                            {t(
                                'common.create_project_desc_enterprise',
                                'Create a project on the server. Files live in your workspace sandbox — no folder on your computer.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={onCreateProject} className="space-y-4 py-2">
                        <div className="space-y-1">
                            <Label htmlFor="enterprise-project-name" className="text-sm font-medium">
                                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="enterprise-project-name"
                                value={projectName}
                                onChange={(e) => setProjectName(e.target.value)}
                                placeholder={t('common.project_name_placeholder', 'My Great Project')}
                                required
                            />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>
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
