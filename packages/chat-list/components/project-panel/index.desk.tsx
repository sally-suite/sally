import React, { useEffect, useState } from 'react';
import {
    Folder,
    FolderPlus,
    PanelRightClose,
    PanelRightOpen,
    ChevronUp,
    Trash2,
    Loader2,
    Check,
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
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { withLocalScope, withRemoteScope } from 'chat-list/service/backend-scope';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import { IProject } from 'chat-list/types/api/user';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { useLocation, useNavigate } from 'react-router-dom';
import { chatHomePathForProject, isDefaultProject, isHostDefaultProject, joinProjectHomePath, projectHomeWithActiveView } from 'chat-list/utils/chat-project-path';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { resolveTargetLibraryPath } from 'chat-list/project-sources/switch-library-path';
import { applyProjectBackendScope } from 'chat-list/service/backend-scope';

interface IProjectPanelProps {
    className?: string;
    onProjectSelect?: (project: IProject) => void;
}

export default function ProjectPanel(props: IProjectPanelProps) {
    const { onProjectSelect, className } = props;
    const navigate = useNavigate();
    const location = useLocation();
    const filesActive = location.pathname.endsWith('/files') || location.pathname === '/files';
    const { t } = useTranslation(['base']);

    const currentProject = useProjectStore((s) => s.currentProject);
    const projects = useProjectStore((s) => s.projects);
    const setProjects = useProjectStore((s) => s.setProjects);
    const projectsLoading = useProjectStore((s) => s.projectsLoading);
    const docType = chatActions.docType;
    const projectHome = chatHomePathForProject(currentProject || { id: 0, backend: 'local' });
    const { showAlert } = useAlert();
    const [open, setOpen] = useState(false);
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [deletingKey, setDeletingKey] = useState<string | null>(null);

    const handleCreateProject = async ({ name, path }: { name: string; path?: string }) => {
        return withLocalScope(() => userApi.addProject({
            name,
            description: '',
            storage: 'local',
            path: path || '',
        }));
    };

    const handleProjectCreated = async (newProject: IProject) => {
        // Reload local projects, keep remote entries in the merged list
        const list = await withLocalScope(() => userApi.getProjects(null));
        setProjects((prev) => [
            ...(prev || []).filter((p) => p.backend === 'remote'),
            ...((list || []) as IProject[]).map((p) => ({ ...p, backend: 'local' as const })),
        ]);

        // Set active
        onSelectProject(newProject);
    };

    const onToggle = () => {
        setOpen(!open);
    };

    const onSelectProject = (project: IProject, e?: React.MouseEvent) => {
        // Prevent trigger from close if it's from inner buttons
        if (e) {
            e.stopPropagation();
        }
        const sameProject =
            currentProject &&
            currentProject.id === project.id &&
            (currentProject.backend || 'local') === (project.backend || 'local');
        // URL is the source of truth: navigate to the project's home route,
        // keeping the files view open when it is currently active.
        applyProjectBackendScope(project);
        const home = chatHomePathForProject(project);
        navigate(sameProject
            ? projectHomeWithActiveView(location.pathname, home)
            : resolveTargetLibraryPath(
                location.pathname,
                home,
                projectRefFromProject(currentProject || undefined),
                projectRefFromProject(project),
            ));
        if (!sameProject) {
            if (onProjectSelect) {
                onProjectSelect(project);
            }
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
            // Route deletes by backend (local desk vs remote server).
            if ((proj.backend || 'local') === 'remote') {
                await withRemoteScope(() => userApi.removeProject(proj.id));
            } else {
                await withLocalScope(() => userApi.removeProject(proj.id));
            }
            const list = await withLocalScope(() => userApi.getProjects(null));
            // Keep remote rows in merged list; replace local slice only.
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

    const defaultProjectLabel = t('common.default_project', 'Default Project');
    const projectDisplayName = projectsLoading
        ? t('common.loading', 'Loading...')
        : currentProject
            ? // 仅本机默认项目用 i18n 文案；电脑端默认项目应显示其真实名称
              isHostDefaultProject(currentProject)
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
                        'flex flex-row items-center h-6 pl-1 pr-2 w-auto mx-1 bg-white dark:bg-secondary border dark:border-gray-700 justify-start sm:w-auto rounded-full cursor-pointer hover:bg-gray-50 dark:hover:bg-accent',
                        className
                    )}>
                        <span className='flex flex-row justify-center items-center text-gray-500 dark:text-muted-foreground'>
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
                                'text-gray-500 dark:text-muted-foreground cursor-pointer transition-all ml-0.5',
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
                                        const itemName = isDefaultProject(item)
                                            ? ((item.backend === 'remote')
                                                ? t('desk.project_default_remote', 'Default Project (Cloud)')
                                                : defaultProjectLabel)
                                            : item.name;
                                        return (
                                            <div
                                                key={key}
                                                onClick={(e) => onSelectProject(item, e)}
                                                className={cn(
                                                    "group flex flex-row items-center justify-between px-2 py-1.5 text-sm rounded-sm cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-accent transition-colors",
                                                    active ? "bg-primary/5 text-primary font-medium" : "text-gray-700 dark:text-foreground"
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
                                                                    navigate(filesActive ? projectHome : joinProjectHomePath(projectHome, 'files'));
                                                                }}
                                                                className="hidden group-hover:block p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded text-gray-400 hover:text-primary dark:hover:text-primary transition-colors"
                                                                title={filesActive
                                                                    ? t('desk.collapse_files', 'Collapse files')
                                                                    : t('desk.open_files', 'Open files')}
                                                            >
                                                                {filesActive
                                                                    ? <PanelRightClose className="h-4 w-4" />
                                                                    : <PanelRightOpen className="h-4 w-4" />}
                                                            </button>
                                                        </>
                                                    )}
                                                    {!isDefaultProject(item) && (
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
                        className="cursor-pointer py-2 dark:hover:bg-accent"
                    >
                        <FolderPlus className="mr-2 h-4 w-4 text-gray-500 dark:text-muted-foreground" />
                        <span className="font-medium">{t('common.create_project', 'New Project')}</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Create Project Dialog */}
            <CreateProjectDialog
                open={createDialogOpen}
                onOpenChange={setCreateDialogOpen}
                variant="folder"
                createProject={handleCreateProject}
                onCreated={handleProjectCreated}
                showBrowse={docType === 'chat'}
            />
        </>
    );
}
