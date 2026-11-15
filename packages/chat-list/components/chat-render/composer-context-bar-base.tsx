import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Check, ChevronDown, Cloud, Folder, HardDrive, Loader2, File, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';
import { IProject } from 'chat-list/types/api/user';
import { applyProjectBackendScope, withLocalScope, withRemoteScope } from 'chat-list/service/backend-scope';
import { isRemoteAuthenticated, isRemoteConfigured } from 'chat-list/local/remote';
import api from '@api/index';
import userApi from '@api/user';
import FileListViewer from 'chat-list/components/file-list-viewer';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import { cn } from 'chat-list/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from 'chat-list/components/ui/dropdown-menu';
import {
    Dialog,
    DialogContent,
} from 'chat-list/components/ui/dialog';

type BackendKind = 'local' | 'remote';

interface ComposerContextBarProps {
    /** Whether to show the Local/Cloud switch. Only true on desk builds with a connected cloud session. */
    showBackendToggle?: boolean;
}

/**
 * Codex-style row above the composer: local/cloud scope, project list,
 * and a dialog that reuses the project file list to attach files to chat.
 */
export default function ComposerContextBar({ showBackendToggle = false }: ComposerContextBarProps) {
    const { t } = useTranslation(['base']);
    const {
        currentProject,
        setCurrentProject,
        projects,
        projectsLoading,
        loadProjects,
    } = useChatState();
    const [viewKind, setViewKind] = useState<BackendKind>(
        (currentProject?.backend || 'local') as BackendKind
    );

    // When the Local/Cloud switch is hidden (desktop without a cloud session,
    // or the enterprise build), the bar always operates in local scope.
    const activeKind: BackendKind = showBackendToggle ? viewKind : 'local';
    const [fileOpen, setFileOpen] = useState(false);
    const lastByKind = useRef<Partial<Record<BackendKind, IProject>>>({});

    // Create project dialog
    const [createDialogOpen, setCreateDialogOpen] = useState(false);

    const canCreateProject = activeKind === 'local' || isRemoteAuthenticated();

    const handleCreateProject = async ({ name, path }: { name: string; path?: string }) => {
        if (activeKind === 'remote') {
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
        await selectProject(tagged);
    };

    useEffect(() => {
        if (!currentProject) return;
        const kind = (currentProject.backend || 'local') as BackendKind;
        lastByKind.current[kind] = currentProject;
        setViewKind(kind);
    }, [currentProject?.id, currentProject?.backend]);

    const projectList = (projects || []) as IProject[];
    const visibleProjects = useMemo(
        () => projectList.filter((p) => (p.backend || 'local') === viewKind),
        [projectList, viewKind]
    );

    const kindMatches = !!currentProject && (currentProject.backend || 'local') === viewKind;
    const canPickFiles = kindMatches && currentProject != null;

    const selectProject = async (proj: IProject) => {
        let resolved = proj;
        if (proj.id === 0 && !proj.path) {
            try {
                const loadPath = async () => {
                    applyProjectBackendScope(proj);
                    const res = await api.fileProjectPath({ projectId: 0 });
                    return res?.path ?? '';
                };
                const path = proj.backend === 'remote'
                    ? await loadPath()
                    : await withLocalScope(loadPath);
                resolved = { ...proj, path };
            } catch {
                /* keep the project even if the folder path is unavailable */
            }
        }
        setCurrentProject?.(resolved);
        window.dispatchEvent(new CustomEvent('project_changed', { detail: resolved }));
    };

    const switchKind = (kind: BackendKind) => {
        setViewKind(kind);
        if (kind === 'remote' && isRemoteAuthenticated()) {
            void loadProjects?.();
        }
        if ((currentProject?.backend || 'local') === kind) return;
        const list = projectList.filter((p) => (p.backend || 'local') === kind);
        const remembered = lastByKind.current[kind];
        const next = (remembered && list.find((p) => p.id === remembered.id)) || list[0];
        if (next) void selectProject(next);
    };

    const projectLabel = kindMatches && currentProject
        ? currentProject.name
        : t('common.select_project', 'Select project');

    const emptyHint = activeKind === 'remote'
        ? (isRemoteAuthenticated()
            ? t('common.no_projects', 'No projects')
            : t('desk.cloud_login_required', 'Sign in to the enterprise server first'))
        : t('common.no_projects', 'No projects');

    return (
        <>
            <div className="flex items-center gap-1.5 px-1 pb-1 pt-1">
                {showBackendToggle && (
                <div className="flex items-center rounded-md bg-gray-100 p-0.5 dark:bg-slate-900">
                    <button
                        type="button"
                        onClick={() => switchKind('local')}
                        className={cn(
                            'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                            activeKind === 'local'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                                : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                        )}
                    >
                        <HardDrive className="h-3 w-3" />
                        {t('desk.project_section_local', 'Local')}
                    </button>
                    <button
                        type="button"
                        onClick={() => switchKind('remote')}
                        title={isRemoteConfigured() ? undefined : t('desk.cloud_login_required', 'Sign in to the enterprise server first')}
                        className={cn(
                            'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                            activeKind === 'remote'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                                : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200'
                        )}
                    >
                        <Cloud className="h-3 w-3" />
                        {t('desk.project_section_cloud', 'Cloud')}
                    </button>
                </div>
                )}

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className="flex min-w-0 max-w-[220px] items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-gray-700 hover:bg-gray-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            {projectsLoading ? (
                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gray-400" />
                            ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
                            )}
                            <span className="truncate">{projectLabel}</span>
                            <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" className="max-h-64 w-56 overflow-y-auto">
                        {visibleProjects.length === 0 ? (
                            <div className="px-2 py-2 text-xs text-muted-foreground">{emptyHint}</div>
                        ) : (
                            visibleProjects.map((proj) => {
                                const active = kindMatches
                                    && currentProject?.id === proj.id
                                    && (currentProject?.backend || 'local') === (proj.backend || 'local');
                                return (
                                    <DropdownMenuItem
                                        key={`${proj.backend || 'local'}:${proj.id}`}
                                        onSelect={() => { void selectProject(proj); }}
                                        className="gap-2 text-xs"
                                    >
                                        <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                        <span className="min-w-0 flex-1 truncate">{proj.name}</span>
                                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                                    </DropdownMenuItem>
                                );
                            })
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onSelect={() => { setCreateDialogOpen(true); }}
                            disabled={!canCreateProject}
                            className="gap-2 text-xs"
                        >
                            <Plus className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                            <span className="min-w-0 flex-1 truncate">
                                {activeKind === 'remote'
                                    ? t('desk.create_cloud_project', 'Create cloud project')
                                    : t('desk.create_local_project', 'Create local project')}
                            </span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>

                <button
                    type="button"
                    disabled={!canPickFiles}
                    onClick={() => setFileOpen(true)}
                    title={t('common.select_files', 'Select files')}
                    className={cn(
                        'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium',
                        canPickFiles
                            ? 'text-gray-600 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800'
                            : 'cursor-not-allowed text-gray-300 dark:text-slate-600'
                    )}
                >
                    <File className="h-3.5 w-3.5" />
                    {t('common.files', 'Files')}
                </button>
            </div>

            <Dialog open={fileOpen} onOpenChange={setFileOpen}>
                <DialogContent hideHeaderClose={true} className="flex h-[min(72vh,640px)] w-[min(92vw,42rem)] max-w-none flex-col gap-0 overflow-hidden p-0">
                    {/* <DialogHeader className="shrink-0 space-y-1 border-b px-4 py-3 pr-10 text-left">
                        <DialogTitle className="text-sm">
                            {t('common.select_files', 'Select files')}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            {currentProject?.name || t('common.no_active_project', 'No Active Project')}
                        </DialogDescription>
                    </DialogHeader> */}
                    <div className="flex min-h-0 flex-1 flex-col">
                        {fileOpen && (
                            <FileListViewer
                                hideHeader
                                hideUpload
                                closeOnAdd
                                className="min-h-0 flex-1"
                                onClose={() => setFileOpen(false)}
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Create Project Dialog */}
            <CreateProjectDialog
                open={createDialogOpen}
                onOpenChange={setCreateDialogOpen}
                variant={activeKind === 'remote' ? 'sandbox' : 'folder'}
                createProject={handleCreateProject}
                onCreated={handleProjectCreated}
                createDisabled={!canCreateProject}
                disabledHint={
                    activeKind === 'remote' && !isRemoteAuthenticated()
                        ? t('desk.cloud_login_required', 'Sign in to the enterprise server first')
                        : undefined
                }
            />
        </>
    );
}

