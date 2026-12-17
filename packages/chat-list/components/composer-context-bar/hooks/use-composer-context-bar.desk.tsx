import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Cloud, Folder, HardDrive, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { IProject } from 'chat-list/types/api/user';
import {
    applyProjectBackendScope,
    withLocalScope,
    withRemoteScope,
    withSourceScope,
} from 'chat-list/service/backend-scope';
import { isRemoteAuthenticated, getRemoteSources, formatSourceUrl } from 'chat-list/local/remote';
import userApi from '@api/user';
import { DEFAULT_CHAT_PROJECT_ID } from 'chat-list/utils/chat-project-path';
import type { ComposerTabId } from '../composer-tab/types';
import { tabForProject } from '../composer-tab/project-tab.desk';
import {
    DESK_COMPOSER_DEFAULT_TAB,
    visibleDeskComposerTabs,
} from '../composer-tab/tabs.desk';
import { sameProject } from '../composer-tab/same-project';
import type { ComposerContextBarCoreProps, ComposerTabStripItem } from '../components/core';

type DeskCreateTarget =
    | { scope: 'local' }
    | { scope: 'remote'; sourceId?: string; sourceLabel?: string };

interface RemoteGroup {
    sourceId: string;
    sourceLabel: string;
    sourceUrl: string;
    projects: IProject[];
}

export function useComposerContextBarDesk(
    navigateToProject: (project: IProject) => void,
    connectedToCloud: boolean,
): ComposerContextBarCoreProps {
    const { t } = useTranslation(['base']);
    const currentProject = useProjectStore((s) => s.currentProject);
    const projects = useProjectStore((s) => s.projects);
    const projectsLoading = useProjectStore((s) => s.projectsLoading);
    const loadProjects = chatActions.loadProjects;

    const tabDefs = useMemo(() => visibleDeskComposerTabs(connectedToCloud), [connectedToCloud]);
    const hasTabStrip = tabDefs.length > 1;

    const [activeTab, setActiveTab] = useState<ComposerTabId>(() =>
        currentProject ? tabForProject(currentProject) : DESK_COMPOSER_DEFAULT_TAB,
    );
    const [fileOpen, setFileOpen] = useState(false);
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [createTarget, setCreateTarget] = useState<DeskCreateTarget>({ scope: 'local' });
    const [menuOpen, setMenuOpen] = useState(false);

    const activeTabDef = tabDefs.find((tab) => tab.id === activeTab) ?? tabDefs[0];

    useEffect(() => {
        if (!currentProject) return;
        setActiveTab(tabForProject(currentProject));
    }, [currentProject?.id, currentProject?.backend, currentProject?.deviceId]);

    const projectList = (projects || []) as IProject[];
    const visibleProjects = useMemo(() => {
        if (!activeTabDef) return [];
        return projectList.filter(activeTabDef.matchProject);
    }, [projectList, activeTabDef]);

    const groupedRemote = connectedToCloud && activeTab === 'cloud' && activeTabDef?.groupByRemoteSource;
    const remoteGroups = useMemo(() => {
        if (!groupedRemote) return [] as RemoteGroup[];
        const urlById = new Map(getRemoteSources().map((s) => [s.id, s.baseUrl]));
        const groups: RemoteGroup[] = [];
        for (const p of projectList) {
            if (p.backend !== 'remote') continue;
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

    const tabMatches = !!currentProject && !!activeTabDef
        && activeTabDef.matchProject(currentProject);
    const canPickFiles = tabMatches && currentProject != null;

    const canCreateForTarget =
        createTarget.scope === 'local' || !!createTarget.sourceId || isRemoteAuthenticated();

    const selectProject = useCallback(async (proj: IProject) => {
        const changed = !sameProject(currentProject, proj);
        applyProjectBackendScope(proj);
        navigateToProject(proj);
        if (changed) {
            window.dispatchEvent(new CustomEvent('project_changed', { detail: proj }));
        }
    }, [currentProject, navigateToProject]);

    const switchTab = useCallback((tab: ComposerTabId) => {
        setActiveTab(tab);
        const def = tabDefs.find((d) => d.id === tab);
        if (!def || !currentProject || tabForProject(currentProject) === tab) return;
        const list = projectList.filter(def.matchProject);
        const next = list.find((p) => p.id === DEFAULT_CHAT_PROJECT_ID) ?? list[0];
        if (next) void selectProject(next);
    }, [tabDefs, currentProject, projectList, selectProject]);

    const handleCreateProject = useCallback(async ({ name, path }: { name: string; path?: string }) => {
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
    }, [createTarget]);

    const handleProjectCreated = useCallback(async (tagged: IProject) => {
        await loadProjects?.({ force: true });
        await selectProject(tagged);
    }, [loadProjects, selectProject]);

    const openCreateDialog = (target: DeskCreateTarget) => {
        setCreateTarget(target);
        setMenuOpen(false);
        setCreateDialogOpen(true);
    };

    const projectLabel = tabMatches && currentProject
        ? currentProject.name
        : t('common.select_project', 'Select project');

    const emptyHint = activeTab === 'cloud'
        ? (isRemoteAuthenticated()
            ? t('common.no_projects', 'No projects')
            : t('desk.cloud_login_required', 'Sign in to the enterprise server first'))
        : t('common.no_projects', 'No projects');

    const renderProjectItem = (proj: IProject) => {
        const active = tabMatches && sameProject(currentProject, proj);
        return (
            <button
                type="button"
                key={`${proj.backend || 'local'}:${proj.sourceId || ''}:${proj.id}`}
                onClick={() => {
                    setMenuOpen(false);
                    void selectProject(proj);
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-accent"
            >
                <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                <span className="min-w-0 flex-1 truncate">{proj.name}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
            </button>
        );
    };

    const MenuSeparator = () => <div className="my-1 h-px bg-gray-200 dark:bg-border" />;

    const menuContent = groupedRemote ? (
        remoteGroups.length === 0 ? (
            <div className="px-2 py-2 text-xs text-muted-foreground">{emptyHint}</div>
        ) : (
            remoteGroups.map((group, index) => (
                <React.Fragment key={`group-${group.sourceId || index}`}>
                    {index > 0 && <MenuSeparator />}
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
            {activeTabDef?.create?.enabled && (
                <>
                    <MenuSeparator />
                    <button
                        type="button"
                        onClick={() => {
                            openCreateDialog(activeTab === 'cloud' ? { scope: 'remote' } : { scope: 'local' });
                        }}
                        disabled={activeTab === 'cloud' && !isRemoteAuthenticated()}
                        className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 hover:disabled:bg-transparent dark:hover:bg-accent dark:hover:disabled:bg-transparent"
                    >
                        <Plus className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span className="min-w-0 flex-1 truncate">
                            {t(
                                activeTabDef.create.createLabelKey,
                                activeTab === 'cloud' ? 'Create cloud project' : 'Create local project',
                            )}
                        </span>
                    </button>
                </>
            )}
        </>
    );

    const tabStrip: ComposerTabStripItem[] | undefined = hasTabStrip
        ? tabDefs.map((tab) => ({
            id: tab.id,
            label: tab.id === 'local' ? (
                <>
                    <HardDrive className="h-3 w-3" />
                    {t('desk.project_section_local', 'Local')}
                </>
            ) : (
                <>
                    <Cloud className="h-3 w-3" />
                    {t('desk.project_section_cloud', 'Cloud')}
                </>
            ),
        }))
        : undefined;

    const createVariant = createTarget.scope === 'remote' ? 'sandbox' : 'folder';

    return {
        tabStrip,
        activeTab: hasTabStrip ? activeTab : DESK_COMPOSER_DEFAULT_TAB,
        onTabChange: switchTab,
        projectLabel,
        projectsLoading: !!projectsLoading,
        canPickFiles,
        menuOpen,
        onMenuOpenChange: setMenuOpen,
        menuContent,
        fileOpen,
        onFileOpenChange: setFileOpen,
        createDialogOpen,
        onCreateDialogOpenChange: setCreateDialogOpen,
        createVariant,
        createProject: handleCreateProject,
        onProjectCreated: handleProjectCreated,
        createDisabled: !canCreateForTarget,
        createDisabledHint: createTarget.scope === 'remote' && !createTarget.sourceId && !isRemoteAuthenticated()
            ? t('desk.cloud_login_required', 'Sign in to the enterprise server first')
            : undefined,
    };
}