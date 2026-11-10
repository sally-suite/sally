import React, { useEffect, useState, useRef } from 'react';
import {
    Folder,
    FolderPlus,
    PanelRightClose,
    PanelRightOpen,
    ChevronUp,
    Trash2,
    Loader2,
    Check,
    FolderOpen,
    FileText,
    Cloud
} from "lucide-react";
import { Badge } from 'chat-list/components/ui/badge';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "chat-list/components/ui/dropdown-menu";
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
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { withLocalScope } from 'chat-list/service/backend-scope';
import { postRemoteApi } from 'chat-list/utils/remote-fetch';
import { IProject } from 'chat-list/types/api/user';
import useChatState from 'chat-list/hook/useChatState';
import { useAlert } from 'chat-list/components/ui/use-alert';

interface IProjectPanelProps {
    className?: string;
    onProjectSelect?: (project: IProject) => void;
}

export default function ProjectPanel(props: IProjectPanelProps) {
    const { onProjectSelect, className } = props;
    // 文件面板开合状态：与 chat-page 通过 localStorage + toggle_file_panel 事件同步
    const [filePanelOpen, setFilePanelOpen] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('sally-file-panel-open') === 'true';
        }
        return true;
    });
    useEffect(() => {
        const sync = () => setFilePanelOpen(localStorage.getItem('sally-file-panel-open') === 'true');
        window.addEventListener('toggle_file_panel', sync);
        window.addEventListener('project_changed', sync);
        return () => {
            window.removeEventListener('toggle_file_panel', sync);
            window.removeEventListener('project_changed', sync);
        };
    }, []);
    const { t } = useTranslation(['base']);

    const { currentProject, setCurrentProject, projects, setProjects, projectsLoading, docType } = useChatState();
    const { showAlert } = useAlert();
    const [open, setOpen] = useState(false);
    const [createDialogOpen, setCreateDialogOpen] = useState(false);

    // Form states
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    // Default storage is 'local' for desktop version
    const [storage, setStorage] = useState('local');
    const [path, setPath] = useState('');
    const [creating, setCreating] = useState(false);
    const [deletingKey, setDeletingKey] = useState<string | null>(null);
    const folderInputRef = useRef<HTMLInputElement>(null);

    // Handle native folder selection via Electron IPC
    const handleFolderSelected = async () => {
        // Use Electron's native dialog via preload script if available
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.selectFolder) {
            const folderPath = await electronAPI.selectFolder();
            if (folderPath) {
                setPath(folderPath);
            }
        } else {
            // Fallback: try webkitdirectory (limited - only gets folder name)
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
                setPath(folderName);
            }
            if (folderInputRef.current) {
                folderInputRef.current.value = '';
            }
        }
    };

    const onToggle = () => {
        setOpen(!open);
    };

    const onSelectProject = (project: IProject, e?: React.MouseEvent) => {
        // Prevent trigger from close if it's from inner buttons
        if (e) {
            e.stopPropagation();
        }
        setCurrentProject(project);
        const sameProject =
            currentProject &&
            currentProject.id === project.id &&
            (currentProject.backend || 'local') === (project.backend || 'local');
        if (!sameProject) {
            if (onProjectSelect) {
                onProjectSelect(project);
            }
            // Custom window event to notify other modules.
            // Same-project clicks no longer dispatch: file panel open/close is
            // done explicitly via the hover icon (toggle_file_panel event).
            window.dispatchEvent(new CustomEvent('project_changed', { detail: project }));
        }
        setOpen(false);
    };

    const projectKey = (proj: IProject) => `${proj.backend || 'local'}:${proj.id}`;
    const isActiveProject = (proj: IProject) =>
        !!currentProject &&
        currentProject.id === proj.id &&
        (currentProject.backend || 'local') === (proj.backend || 'local');

    const onDeleteProject = async (proj: IProject) => {
        const key = projectKey(proj);
        setDeletingKey(key);
        try {
            // 按 backend 分路：本地只删 desk server，云端只删企业服务器，互不可达
            if ((proj.backend || 'local') === 'remote') {
                await postRemoteApi('/api/project/remove_project', { id: proj.id });
            } else {
                await withLocalScope(() => userApi.removeProject(proj.id));
            }
            const list = await withLocalScope(() => userApi.getProjects(null));
            // 保留合并列表中的云端项目，仅替换本地部分
            setProjects((prev) => [
                ...(prev || []).filter((p) => p.backend === 'remote'),
                ...((list || []) as IProject[]).map((p) => ({ ...p, backend: 'local' as const })),
            ]);
        } catch (error) {
            console.error('Failed to delete project:', error);
        } finally {
            setDeletingKey(null);
        }
    };

    const onCreateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;

        setCreating(true);
        try {
            const newProject = await withLocalScope(() => userApi.addProject({
                name,
                description,
                storage,
                path
            }));

            // Reload local projects, keep remote entries in the merged list
            const list = await withLocalScope(() => userApi.getProjects(null));
            setProjects((prev) => [
                ...(prev || []).filter((p) => p.backend === 'remote'),
                ...((list || []) as IProject[]).map((p) => ({ ...p, backend: 'local' as const })),
            ]);

            // Set active
            onSelectProject(newProject);

            // Reset form
            setName('');
            setDescription('');
            setStorage('local');
            setPath('');
            setCreateDialogOpen(false);
        } catch (error) {
            console.error('Failed to create project:', error);
        } finally {
            setCreating(false);
        }
    };

    const defaultProjectLabel = t('common.default_project', 'Default Project');
    const projectDisplayName = projectsLoading
        ? t('common.loading', 'Loading...')
        : currentProject
            ? currentProject.id === 0
                ? defaultProjectLabel
                : currentProject.name
            : t('common.select_project', 'Select Project');

    return (
        <>
            {open && (
                <div
                    className='bg-transparent fixed top-0 right-0 bottom-0 left-0 z-10 pointer-events-auto'
                    onClick={onToggle}
                ></div>
            )}
            <DropdownMenu open={open} mask={true} onOpenChange={onToggle}>
                <DropdownMenuTrigger asChild onClick={onToggle}>
                    <div className={cn(
                        'flex flex-row items-center h-6 pl-1 pr-2 w-auto mx-1 bg-white dark:bg-gray-800 border dark:border-gray-700 justify-start sm:w-auto rounded-full cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700',
                        className
                    )}>
                        <span className='flex flex-row justify-center items-center text-gray-500 dark:text-gray-400'>
                            <Folder height={14} width={14} className="mx-0.5" />
                        </span>
                        <span className={cn(
                            'text-sm ml-0.5 truncate max-w-[80px] font-medium dark:text-gray-500',
                            projectsLoading && 'text-gray-400',
                            !projectsLoading && (!projects || projects.length === 0) && 'text-gray-400'
                        )}>
                            {projectDisplayName}
                        </span>
                        <span>
                            <ChevronUp height={16} width={16} className={cn(
                                'text-gray-500 dark:text-gray-400 cursor-pointer transition-all ml-0.5',
                                open ? 'rotate-180' : ''
                            )} />
                        </span>
                    </div>
                </DropdownMenuTrigger>

                <DropdownMenuContent className="ml-1 mr-1 w-64" side='top' align='start'>
                    <div>
                        <DropdownMenuLabel className="flex flex-row justify-between items-center py-1.5 px-2">
                            <span className="text-sm font-semibold">{t('common.projects', 'Projects')}</span>
                            {projectsLoading && <Loader2 className="animate-spin h-3.5 w-3.5 text-gray-400 dark:text-gray-500" />}
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup className='max-h-60 overflow-y-auto py-1'>
                            {projects.length === 0 ? (
                                <div className="text-xs text-gray-400 dark:text-gray-500 text-center py-4">
                                    {t('common.no_projects', 'No projects found')}
                                </div>
                            ) : (
                                (() => {
                                    const list = projects as IProject[];
                                    const localProjects = list.filter((p) => (p.backend || 'local') === 'local');
                                    const remoteProjects = list.filter((p) => p.backend === 'remote');
                                    const renderRow = (item: IProject) => {
                                        const key = `${item.backend || 'local'}:${item.id}`;
                                        const active = isActiveProject(item);
                                        const isDeleting = deletingKey === key;
                                        const itemName = item.id === 0
                                            ? ((item.backend === 'remote')
                                                ? t('desk.project_default_remote', 'Default Project (Cloud)')
                                                : defaultProjectLabel)
                                            : item.name;
                                        return (
                                            <div
                                                key={key}
                                                onClick={(e) => onSelectProject(item, e)}
                                                className={cn(
                                                    "group flex flex-row items-center justify-between px-2 py-1.5 text-sm rounded-sm cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors",
                                                    active ? "bg-primary/5 text-primary font-medium" : "text-gray-700 dark:text-gray-300"
                                                )}
                                            >
                                                <div className="flex flex-row items-center truncate mr-2">
                                                    {item.backend === 'remote'
                                                        ? <Cloud className={cn("h-4 w-4 mr-2 flex-shrink-0", active ? "text-primary" : "text-gray-400 dark:text-gray-500")} />
                                                        : <Folder className={cn("h-4 w-4 mr-2 flex-shrink-0", active ? "text-primary" : "text-gray-400 dark:text-gray-500")} />}
                                                    <span className="truncate">{itemName}</span>
                                                    {item.backend === 'remote' && item.shared && (
                                                        <Badge variant="outline" className="ml-2 text-[9px] px-1 py-0 h-4">
                                                            {t('desk.shared', 'Shared')}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="flex flex-row items-center gap-1">
                                                    {active && (
                                                        <>
                                                            <Check className="h-4 w-4 text-primary group-hover:hidden" />
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    window.dispatchEvent(new CustomEvent('toggle_file_panel'));
                                                                }}
                                                                className="hidden group-hover:block p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded text-gray-400 hover:text-primary dark:hover:text-primary transition-colors"
                                                                title={filePanelOpen
                                                                    ? t('desk.collapse_files', 'Collapse files')
                                                                    : t('desk.open_files', 'Open files')}
                                                            >
                                                                {filePanelOpen
                                                                    ? <PanelRightClose className="h-4 w-4" />
                                                                    : <PanelRightOpen className="h-4 w-4" />}
                                                            </button>
                                                        </>
                                                    )}
                                                    {item.id !== 0 && (
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); void onDeleteProject(item); }}
                                                            className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 transition-colors"
                                                            disabled={isDeleting}
                                                        >
                                                            {isDeleting ? (
                                                                <Loader2 className="animate-spin h-3.5 w-3.5" />
                                                            ) : (
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    };
                                    const section = (label: string, items: IProject[]) => (
                                        items.length === 0 ? null : (
                                            <div key={label}>
                                                <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide">
                                                    {label}
                                                </div>
                                                {items.map(renderRow)}
                                            </div>
                                        )
                                    );
                                    return [
                                        section(t('desk.project_section_local', 'Local'), localProjects),
                                        section(t('desk.project_section_cloud', 'Cloud'), remoteProjects),
                                    ];
                                })()
                            )}
                        </DropdownMenuGroup>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onClick={() => {
                            setCreateDialogOpen(true);
                            setOpen(false);
                        }}
                        className="cursor-pointer py-2 dark:hover:bg-gray-700"
                    >
                        <FolderPlus className="mr-2 h-4 w-4 text-gray-500 dark:text-gray-400" />
                        <span className="font-medium">{t('common.create_project', 'New Project')}</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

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
                            <Label htmlFor="name" className="text-right">
                                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder={t('common.project_name_placeholder', "My Great Project")}
                                required
                            />
                        </div>
                        {/* Local Storage Configuration */}
                        <div className="space-y-1">
                            <Label className="text-right">
                                {t('common.storage_type', 'Storage Type')}
                            </Label>
                            <div className="flex items-center gap-2 p-2.5 rounded-md border dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
                                <FolderOpen className="h-4 w-4 text-primary" />
                                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                    {t('common.storage_local', 'Local Folder')}
                                </span>
                                <span className="text-[10px] text-gray-400 dark:text-gray-500 ml-auto">Desktop</span>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <Label htmlFor="localPath" className="text-right">
                                {t('common.storage_path', 'Folder Path')}
                            </Label>
                            <div className="flex gap-2">
                                <Input
                                    id="localPath"
                                    value={path}
                                    onChange={(e) => setPath(e.target.value)}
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
                                {
                                    docType == 'chat' && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleFolderSelected}
                                            className="flex-shrink-0"
                                            title={t('common.browse_folder', 'Browse Folder')}
                                        >
                                            <FolderOpen className="h-4 w-4 mr-1" />
                                            {t('common.browse', 'Browse')}
                                        </Button>
                                    )
                                }
                            </div>
                            {path && (
                                <p className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-1 mt-1">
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
                            <Button type="submit" disabled={creating}>
                                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {t('common.create', 'Create')}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
