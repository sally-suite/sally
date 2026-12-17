import React, { useState } from 'react';
import {
    Folder,
    FolderPlus,
    ChevronUp,
    Trash2,
    Loader2,
    Check
} from "lucide-react";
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
import { IProject } from 'chat-list/types/api/user';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useAlert } from 'chat-list/components/ui/use-alert';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import { chatHomePath, isHostDefaultProject, projectHomeWithActiveView } from 'chat-list/utils/chat-project-path';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { resolveTargetLibraryPath } from 'chat-list/project-sources/switch-library-path';
import { useLocation, useNavigate } from 'react-router-dom';

interface IProjectPanelProps {
    className?: string;
    onProjectSelect?: (project: IProject) => void;
}

export default function ProjectPanel(props: IProjectPanelProps) {
    const { onProjectSelect, className } = props;
    const { t } = useTranslation(['base']);

    const navigate = useNavigate();
    const location = useLocation();
    const currentProject = useProjectStore((s) => s.currentProject);
    const projects = useProjectStore((s) => s.projects);
    const setProjects = useProjectStore((s) => s.setProjects);
    const projectsLoading = useProjectStore((s) => s.projectsLoading);
    const { showAlert } = useAlert();
    const [open, setOpen] = useState(false);
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);

    const onToggle = () => {
        setOpen(!open);
    };

    const onSelectProject = (project: IProject, e?: React.MouseEvent) => {
        // Prevent trigger from close if it's from inner buttons
        if (e) {
            e.stopPropagation();
        }
        const home = chatHomePath(project.id);
        const sameProject = currentProject?.id === project.id;
        navigate(sameProject
            ? projectHomeWithActiveView(location.pathname, home)
            : resolveTargetLibraryPath(
                location.pathname,
                home,
                projectRefFromProject(currentProject || undefined),
                projectRefFromProject(project),
            ));
        if (onProjectSelect) {
            onProjectSelect(project);
        }
        // Custom window event to notify other modules
        window.dispatchEvent(new CustomEvent('project_changed', { detail: project }));
        setOpen(false);
    };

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
        // Reload projects
        const list = await userApi.getProjects(null);
        setProjects(list || []);

        // Set active
        onSelectProject(newProject);
    };

    const onDeleteProject = (id: number, e: React.MouseEvent) => {
        e.stopPropagation(); // Avoid selecting the project when deleting
        showAlert({
            title: t('common.confirm_remove_project_title', 'Remove Project'),
            description: t('common.confirm_remove_project', 'Are you sure you want to remove this project?'),
            confirmText: t('common.remove', 'Remove'),
            cancelText: t('common.cancel', 'Cancel'),
            onConfirm: async () => {
                setDeletingId(id);
                try {
                    await userApi.removeProject(id);
                    const list = await userApi.getProjects(null);
                    setProjects(list || []);

                    // If active project was deleted, select another one
                    if (currentProject && currentProject.id === id) {
                        if (list && list.length > 0) {
                            onSelectProject(list[0]);
                        } else {
                            const defaultProject = {
                                id: 0,
                                name: t('common.default_project', 'Default Project'),
                                email: '',
                                storage: 'local',
                                path: '/'
                            };
                            navigate(chatHomePath(0));
                            window.dispatchEvent(new CustomEvent('project_changed', { detail: defaultProject }));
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

    const defaultProjectLabel = t('common.default_project', 'Default Project');
    const projectDisplayName = projectsLoading
        ? t('common.loading', 'Loading...')
        : currentProject
            // Match by id alone conflates desktop default projects with cloud default; desktop uses its own name.
            ? isHostDefaultProject(currentProject)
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
                                projects.map((item) => {
                                    const isActive = currentProject && currentProject.id === item.id;
                                    const isDeleting = deletingId === item.id;
                                    const itemName = item.id === 0 ? defaultProjectLabel : item.name;
                                    return (
                                        <div
                                            key={item.id}
                                            onClick={(e) => onSelectProject(item, e)}
                                            className={cn(
                                                "flex flex-row items-center justify-between px-2 py-1.5 text-sm rounded-sm cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-accent transition-colors",
                                                isActive ? "bg-primary/5 text-primary font-medium" : "text-gray-700 dark:text-foreground"
                                            )}
                                        >
                                            <div className="flex flex-row items-center truncate mr-2">
                                                <Folder className={cn("h-4 w-4 mr-2 flex-shrink-0", isActive ? "text-primary" : "text-gray-400 dark:text-gray-500")} />
                                                <span className="truncate">{itemName}</span>
                                            </div>
                                            <div className="flex flex-row items-center gap-1">
                                                {isActive && <Check className="h-4 w-4 text-primary" />}
                                                {item.id !== 0 && (
                                                    <button
                                                        onClick={(e) => onDeleteProject(item.id, e)}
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
                                })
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
                variant="sandbox"
                createProject={handleCreateProject}
                onCreated={handleProjectCreated}
            />
        </>
    );
}
