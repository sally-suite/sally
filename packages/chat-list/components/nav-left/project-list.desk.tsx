import React, { useCallback, useEffect, useState } from 'react';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { Folder, Plus, Loader2, Check, FolderOpen, ChevronLeft, ChevronRight, Settings } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import { applyProjectBackendScope, withLocalScope, withRemoteScope, withSourceScope } from 'chat-list/service/backend-scope';
import { isRemoteAuthenticated, getRemoteSources, formatSourceUrl } from 'chat-list/local/remote';
import { IProject } from 'chat-list/types/api/user';
import { Badge } from 'chat-list/components/ui/badge';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    chatHomePathForProject,
    isDefaultProject,
    isProjectLibraryPath,
    projectHomeWithActiveView,
} from 'chat-list/utils/chat-project-path';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { resolveTargetLibraryPath } from 'chat-list/project-sources/switch-library-path';
import ProjectSourceNav from './project-source-nav';
import DeskProjectSettingsDialog from 'chat-list/components/project-settings-dialog/index';
import EnterpriseProjectSettingsDialog from 'chat-list/components/project-settings-dialog/index.enter';

interface IProjectListProps {
    onOpen?: (open: boolean) => void;
}

/** Where a new project is created: the desk server, or one enterprise source
 * (sourceId '' = the legacy default-source cache path). */
type CreateTarget =
    | { scope: 'local' }
    | { scope: 'remote'; sourceId?: string; sourceLabel?: string };

export default function ProjectList(props: IProjectListProps) {
    const { onOpen } = props;
    const navigate = useNavigate();
    const location = useLocation();
    const libraryPathActive = isProjectLibraryPath(location.pathname);
    const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
    const { t } = useTranslation(['base']);
    const currentProject = useProjectStore((s) => s.currentProject);
    const projects = useProjectStore((s) => s.projects);
    const projectsLoading = useProjectStore((s) => s.projectsLoading);
    // 切换项目须走 chatActions 包装版（写 localStorage.current_project + backend scope）
    const setCurrentProject = chatActions.setCurrentProject;
    const loadProjects = chatActions.loadProjects;

    useEffect(() => {
        if (!currentProject || !libraryPathActive) return;
        const key = `${currentProject.backend || 'local'}:${currentProject.sourceId || ''}:${currentProject.id}`;
        setExpandedKeys((prev) => new Set(prev).add(key));
    }, [currentProject, libraryPathActive]);

    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
    const [settingsProject, setSettingsProject] = useState<IProject | null>(null);

    // Create Project States
    const [createTarget, setCreateTarget] = useState<CreateTarget>({ scope: 'local' });
    // Only the legacy default-source target depends on the single-value cache.
    const needsDefaultRemoteAuth =
        createTarget.scope === 'remote' && !createTarget.sourceId && !isRemoteAuthenticated();

    const openCreateDialog = (target: CreateTarget) => {
        setCreateTarget(target);
        setCreateDialogOpen(true);
    };

    const handleCreateProject = async ({ name, path }: { name: string; path?: string }) => {
        if (createTarget.scope === 'remote') {
            const create = () => userApi.addProject({ name, description: '' });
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
        await loadProjects?.({ force: true });
        // URL is the source of truth: jump to the new project's home route.
        navigate(chatHomePathForProject(tagged));
        window.dispatchEvent(new CustomEvent('project_changed', { detail: tagged }));
    };

    const projectKey = (proj: IProject) => `${proj.backend || 'local'}:${proj.sourceId || ''}:${proj.id}`;

    const sameProject = (a: IProject | null | undefined, b: IProject | null | undefined) =>
        !!a && !!b
        && a.id === b.id
        && (a.backend || 'local') === (b.backend || 'local')
        && (a.sourceId || '') === (b.sourceId || '');

    const toggleExpanded = (key: string) => {
        setExpandedKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const selectProject = (proj: IProject) => {
        const home = chatHomePathForProject(proj);
        const target = sameProject(currentProject, proj)
            ? home
            : resolveTargetLibraryPath(
                location.pathname,
                home,
                projectRefFromProject(currentProject || undefined),
                projectRefFromProject(proj),
            );
        applyProjectBackendScope(proj);
        navigate(target);
        setExpandedKeys((prev) => new Set(prev).add(projectKey(proj)));
        if (!sameProject(currentProject, proj)) {
            window.dispatchEvent(new CustomEvent('project_changed', { detail: proj }));
        }
        onOpen?.(false);
    };

    const openProjectSettings = (proj: IProject, e: React.MouseEvent) => {
        e.stopPropagation();
        applyProjectBackendScope(proj);
        setSettingsProject(proj);
        setProjectSettingsOpen(true);
    };

    const reloadProjectsForced = useCallback(
        () => loadProjects?.({ force: true }),
        [loadProjects],
    );

    const projList = (projects || []) as IProject[];
    const localProjects = projList.filter((p) => (p.backend || 'local') === 'local');
    const remoteRows = projList.filter((p) => p.backend === 'remote');

    // Section per enterprise source, in merged order (useProject pushes
    // sources in connection order). '' = legacy default-source group.
    const sourceUrlById = new Map(getRemoteSources().map((s) => [s.id, s.baseUrl]));
    const remoteGroups: { sourceId: string; sourceLabel: string; sourceUrl: string; rows: IProject[] }[] = [];
    for (const p of remoteRows) {
        const key = p.sourceId || '';
        let group = remoteGroups.find((g) => g.sourceId === key);
        if (!group) {
            group = { sourceId: key, sourceLabel: p.sourceLabel || '', sourceUrl: sourceUrlById.get(key) || '', rows: [] };
            remoteGroups.push(group);
        }
        group.rows.push(p);
    }

    const groupTitle = (group: { sourceId: string; sourceLabel: string }) => {
        if (!group.sourceId) {
            return isRemoteAuthenticated()
                ? t('desk.project_section_cloud', 'Cloud')
                : t('desk.project_section_cloud_login', 'Cloud (sign in)');
        }
        return group.sourceLabel || group.sourceId;
    };

    const showProjectSettings = (proj: IProject, isActive: boolean) =>
        isActive && (proj.backend === 'remote' ? proj.id > 0 : true);

    const renderProjectRow = (proj: IProject) => {
        const isActive = sameProject(currentProject, proj);
        const itemName = proj.name;
        const key = projectKey(proj);
        const expanded = isActive && expandedKeys.has(key);
        return (
            <div key={key} className="flex flex-col gap-0.5">
                <div
                    onClick={() => selectProject(proj)}
                    className={cn(
                        'flex flex-row items-center gap-2.5 w-full px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-all duration-150',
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
                    {proj.backend === 'remote' && proj.shared && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                            {t('desk.shared', 'Shared')}
                        </Badge>
                    )}
                    <div className="flex flex-row items-center gap-0.5 flex-shrink-0">
                        {isActive && <Check size={12} className="text-primary shrink-0" />}
                        {isActive && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    toggleExpanded(key);
                                }}
                                className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-primary dark:hover:text-primary transition-all"
                                title={expanded
                                    ? t('desk.collapse_project_menu', 'Collapse menu')
                                    : t('desk.expand_project_menu', 'Expand menu')}
                            >
                                {expanded ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
                            </button>
                        )}
                        {showProjectSettings(proj, isActive) && (
                            <button
                                type="button"
                                onClick={(e) => openProjectSettings(proj, e)}
                                className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground transition-colors"
                                title={t('common.project_settings', 'Project Settings')}
                            >
                                <Settings size={11} />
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
    };

    const renderSection = (
        title: string,
        list: IProject[],
        options?: { createTarget?: CreateTarget; showCreate?: boolean; subtitle?: string },
    ) => {
        if (!list.length) return null;
        const showCreate = options?.showCreate && options?.createTarget;
        return (
            <div className="flex flex-col gap-0.5">
                <div className="flex flex-row items-center justify-between gap-1 px-2 pt-1">
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            {title}
                        </span>
                        {options?.subtitle && (
                            <span
                                className="truncate text-[9px] leading-tight text-gray-400 dark:text-muted-foreground"
                                title={options.subtitle}
                            >
                                {options.subtitle}
                            </span>
                        )}
                    </div>
                    {showCreate && (
                        <button
                            type="button"
                            onClick={() => openCreateDialog(options!.createTarget!)}
                            className="p-0.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                            title={
                                options!.createTarget!.scope === 'remote'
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
                <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-muted-foreground">
                    {t('common.projects', 'Projects')}
                </span>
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
                        <>
                            {renderSection(t('desk.project_section_local', 'Local'), localProjects, {
                                createTarget: { scope: 'local' },
                                showCreate: true,
                            })}
                            {remoteGroups.map((group) =>
                                renderSection(
                                    groupTitle(group),
                                    group.rows,
                                    {
                                        createTarget: {
                                            scope: 'remote',
                                            sourceId: group.sourceId || undefined,
                                            sourceLabel: group.sourceLabel || undefined,
                                        },
                                        showCreate: group.sourceId
                                            ? true
                                            : isRemoteAuthenticated(),
                                        subtitle: group.sourceUrl ? formatSourceUrl(group.sourceUrl) : undefined,
                                    },
                                ),
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Create Project Dialog */}
            <CreateProjectDialog
                open={createDialogOpen}
                onOpenChange={setCreateDialogOpen}
                variant={createTarget.scope === 'remote' ? 'sandbox' : 'folder'}
                createProject={handleCreateProject}
                onCreated={handleProjectCreated}
                createDisabled={needsDefaultRemoteAuth}
                disabledHint={needsDefaultRemoteAuth
                    ? t('desk.cloud_login_required', 'Sign in to the enterprise server first')
                    : undefined}
            />

            {settingsProject?.backend === 'remote' ? (
                <EnterpriseProjectSettingsDialog
                    open={projectSettingsOpen}
                    onOpenChange={setProjectSettingsOpen}
                    project={settingsProject}
                    setCurrentProject={setCurrentProject}
                    reloadProjects={reloadProjectsForced}
                />
            ) : (
                <DeskProjectSettingsDialog
                    open={projectSettingsOpen}
                    onOpenChange={setProjectSettingsOpen}
                    project={settingsProject}
                    setCurrentProject={setCurrentProject}
                    reloadProjects={reloadProjectsForced}
                />
            )}
        </>
    );
}
