import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Cloud, Folder, HardDrive, Loader2, File, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';
import { IProject } from 'chat-list/types/api/user';
import { applyProjectBackendScope, withLocalScope, withRemoteScope, withSourceScope } from 'chat-list/service/backend-scope';
import { isRemoteAuthenticated, isRemoteConfigured, getRemoteSources, formatSourceUrl } from 'chat-list/local/remote';
import api from '@api/index';
import userApi from '@api/user';
import ProjectFilePickerDialog from 'chat-list/components/file-list-viewer/project-file-picker-dialog';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import { DEFAULT_CHAT_PROJECT_ID } from 'chat-list/utils/chat-project-path';
import { cn } from 'chat-list/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from 'chat-list/components/ui/dropdown-menu';

type BackendKind = 'local' | 'remote';

interface ComposerContextBarProps {
    /** Whether to show the Local/Cloud switch. Only true on desk builds with a connected cloud session. */
    showBackendToggle?: boolean;
    /** Desk only: split the Cloud view into one group per enterprise source (like the left sidebar). */
    groupRemoteBySource?: boolean;
    /**
     * Desk only: drives project switching through the URL. When provided the
     * bar never writes the project store directly — it applies the backend
     * scope, then navigates; useProjectUrlSync applies the full project. This
     * keeps the URL the single source of truth (deep links, back/forward).
     */
    navigateToProject?: (project: IProject) => void;
}

type CreateTarget =
    | { scope: 'local' }
    | { scope: 'remote'; sourceId?: string; sourceLabel?: string };

interface RemoteGroup {
    sourceId: string;
    sourceLabel: string;
    sourceUrl: string;
    projects: IProject[];
}

function sameProject(a: IProject | null | undefined, b: IProject | null | undefined): boolean {
    return !!a && !!b
        && a.id === b.id
        && (a.backend || 'local') === (b.backend || 'local')
        && (a.sourceId || '') === (b.sourceId || '');
}

/**
 * Codex-style row above the composer: local/cloud scope, project list,
 * and a dialog that reuses the project file list to attach files to chat.
 */
export default function ComposerContextBar({ showBackendToggle = false, groupRemoteBySource = false, navigateToProject }: ComposerContextBarProps) {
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

    // Create project dialog
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [createTarget, setCreateTarget] = useState<CreateTarget>({ scope: 'local' });
    const [menuOpen, setMenuOpen] = useState(false);

    // Only the legacy default-source target depends on the single-value cache;
    // a group header always belongs to a connected source.
    const canCreateForTarget =
        createTarget.scope === 'local' || !!createTarget.sourceId || isRemoteAuthenticated();

    const openCreateDialog = (target: CreateTarget) => {
        setCreateTarget(target);
        setMenuOpen(false);
        setCreateDialogOpen(true);
    };

    const handleCreateProject = async ({ name, path }: { name: string; path?: string }) => {
        if (createTarget.scope === 'remote') {
            const create = () => userApi.addProject({
                name,
                description: '',
            });
            const newProject = createTarget.sourceId
                ? await withSourceScope(createTarget.sourceId, create)
                : await withRemoteScope(create);
            return {
                ...newProject,
                backend: 'remote' as const,
                storage: 'local' as const,
                sourceId: createTarget.sourceId,
                sourceLabel: createTarget.sourceLabel,
            };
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
        // Keep the toggle in sync with the active project (the URL drives it
        // on desk via useProjectUrlSync, so this also covers deep links).
        setViewKind((currentProject.backend || 'local') as BackendKind);
    }, [currentProject?.id, currentProject?.backend]);

    const projectList = (projects || []) as IProject[];
    const visibleProjects = useMemo(
        () => projectList.filter((p) => (p.backend || 'local') === viewKind),
        [projectList, viewKind]
    );

    // Desk only: one group per enterprise source in the Cloud view (same
    // section order as the left sidebar — source connection order).
    const groupedRemote = groupRemoteBySource && viewKind === 'remote';
    const remoteGroups = useMemo(() => {
        if (!groupedRemote) return [] as RemoteGroup[];
        const urlById = new Map(getRemoteSources().map((s) => [s.id, s.baseUrl]));
        const groups: RemoteGroup[] = [];
        for (const p of projectList) {
            if ((p.backend || 'local') !== 'remote') continue;
            const key = p.sourceId || '';
            let group = groups.find((g) => g.sourceId === key);
            if (!group) {
                group = {
                    sourceId: key,
                    sourceLabel: p.sourceLabel || '',
                    sourceUrl: urlById.get(key) || '',
                    projects: [],
                };
                groups.push(group);
            }
            group.projects.push(p);
        }
        return groups;
    }, [projectList, groupedRemote]);

    const kindMatches = !!currentProject && (currentProject.backend || 'local') === viewKind;
    const canPickFiles = kindMatches && currentProject != null;

    const selectProject = async (proj: IProject) => {
        // URL-driven mode (desk): the router owns the project context. Apply
        // the backend scope immediately so in-flight API calls hit the right
        // server, then navigate — useProjectUrlSync applies the full project
        // (including its lazily resolved folder path).
        if (navigateToProject) {
            const changed = !sameProject(currentProject, proj);
            applyProjectBackendScope(proj);
            navigateToProject(proj);
            if (changed) {
                window.dispatchEvent(new CustomEvent('project_changed', { detail: proj }));
            }
            return;
        }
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
        // Switching scope always lands on that scope's default project
        // (id 0), falling back to the first one when it is not in the list.
        const list = projectList.filter((p) => (p.backend || 'local') === kind);
        const next = list.find((p) => p.id === DEFAULT_CHAT_PROJECT_ID) ?? list[0];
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

    const renderProjectItem = (proj: IProject) => {
        const active = kindMatches && sameProject(currentProject, proj);
        return (
            <DropdownMenuItem
                key={`${proj.backend || 'local'}:${proj.sourceId || ''}:${proj.id}`}
                onSelect={() => { void selectProject(proj); }}
                className="gap-2 text-xs"
            >
                <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                <span className="min-w-0 flex-1 truncate">{proj.name}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
            </DropdownMenuItem>
        );
    };

    return (
        <>
            <div className="flex items-center gap-1.5 px-1 pb-1 pt-1">
                {showBackendToggle && (
                <div className="flex items-center rounded-md bg-gray-100 p-0.5 dark:bg-card">
                    <button
                        type="button"
                        onClick={() => switchKind('local')}
                        className={cn(
                            'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                            activeKind === 'local'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-secondary dark:text-foreground'
                                : 'text-gray-500 hover:text-gray-800 dark:text-muted-foreground dark:hover:text-foreground'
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
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-secondary dark:text-foreground'
                                : 'text-gray-500 hover:text-gray-800 dark:text-muted-foreground dark:hover:text-foreground'
                        )}
                    >
                        <Cloud className="h-3 w-3" />
                        {t('desk.project_section_cloud', 'Cloud')}
                    </button>
                </div>
                )}

                <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className="flex min-w-0 max-w-[220px] items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-gray-700 hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent"
                        >
                            {projectsLoading ? (
                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gray-400" />
                            ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-muted-foreground" />
                            )}
                            <span className="truncate">{projectLabel}</span>
                            <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" className="max-h-64 w-56 overflow-y-auto">
                        {groupedRemote ? (
                            remoteGroups.length === 0 ? (
                                <div className="px-2 py-2 text-xs text-muted-foreground">{emptyHint}</div>
                            ) : (
                                remoteGroups.map((group, index) => (
                                    <React.Fragment key={`group-${group.sourceId || index}`}>
                                        {index > 0 && <DropdownMenuSeparator />}
                                        <div className="flex items-center justify-between gap-1 px-2 pb-0.5 pt-1.5">
                                            <div className="flex min-w-0 flex-col">
                                                <span className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                                    {group.sourceLabel || group.sourceId || t('desk.project_section_cloud', 'Cloud')}
                                                </span>
                                                {group.sourceUrl && (
                                                    <span
                                                        className="truncate text-[9px] leading-tight text-gray-400 dark:text-muted-foreground"
                                                        title={formatSourceUrl(group.sourceUrl)}
                                                    >
                                                        {formatSourceUrl(group.sourceUrl)}
                                                    </span>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => openCreateDialog({
                                                    scope: 'remote',
                                                    sourceId: group.sourceId || undefined,
                                                    sourceLabel: group.sourceLabel || undefined,
                                                })}
                                                className="rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600 dark:hover:bg-accent dark:hover:text-foreground"
                                                title={t('desk.create_cloud_project', 'Create cloud project')}
                                            >
                                                <Plus className="h-3 w-3" />
                                            </button>
                                        </div>
                                        {group.projects.map((proj) => renderProjectItem(proj))}
                                    </React.Fragment>
                                ))
                            )
                        ) : (
                            <>
                                {visibleProjects.length === 0 ? (
                                    <div className="px-2 py-2 text-xs text-muted-foreground">{emptyHint}</div>
                                ) : (
                                    visibleProjects.map((proj) => renderProjectItem(proj))
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onSelect={() => {
                                        openCreateDialog(activeKind === 'remote' ? { scope: 'remote' } : { scope: 'local' });
                                    }}
                                    disabled={activeKind === 'remote' && !isRemoteAuthenticated()}
                                    className="gap-2 text-xs"
                                >
                                    <Plus className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                    <span className="min-w-0 flex-1 truncate">
                                        {activeKind === 'remote'
                                            ? t('desk.create_cloud_project', 'Create cloud project')
                                            : t('desk.create_local_project', 'Create local project')}
                                    </span>
                                </DropdownMenuItem>
                            </>
                        )}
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
                            ? 'text-gray-600 hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent'
                            : 'cursor-not-allowed text-gray-300 dark:text-muted-foreground'
                    )}
                >
                    <File className="h-3.5 w-3.5" />
                    {t('common.files', 'Files')}
                </button>
            </div>

            <ProjectFilePickerDialog open={fileOpen} onOpenChange={setFileOpen} />

            {/* Create Project Dialog */}
            <CreateProjectDialog
                open={createDialogOpen}
                onOpenChange={setCreateDialogOpen}
                variant={createTarget.scope === 'remote' ? 'sandbox' : 'folder'}
                createProject={handleCreateProject}
                onCreated={handleProjectCreated}
                createDisabled={!canCreateForTarget}
                disabledHint={
                    createTarget.scope === 'remote' && !createTarget.sourceId && !isRemoteAuthenticated()
                        ? t('desk.cloud_login_required', 'Sign in to the enterprise server first')
                        : undefined
                }
            />
        </>
    );
}

