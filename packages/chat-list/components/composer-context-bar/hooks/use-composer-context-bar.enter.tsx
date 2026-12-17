import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Cloud, Folder, Loader2, Monitor, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { useRelayDeviceProjects } from 'chat-list/hook/useRelayDeviceProjects';
import { IProject } from 'chat-list/types/api/user';
import { applyProjectBackendScope } from 'chat-list/service/backend-scope';
import { applyProjectRelayScope } from 'chat-list/service/relay-scope';
import userApi from '@api/user';
import { DEFAULT_CHAT_PROJECT_ID } from 'chat-list/utils/chat-project-path';
import { cn } from 'chat-list/lib/utils';
import type { ComposerTabId } from '../composer-tab/types';
import { tabForProject } from '../composer-tab/project-tab.enter';
import { ENTER_COMPOSER_DEFAULT_TAB, ENTER_COMPOSER_TABS, enterTabById } from '../composer-tab/tabs.enter';
import { sameProject } from '../composer-tab/same-project';
import type { ComposerContextBarCoreProps, ComposerTabStripItem } from '../components/core';

export function useComposerContextBarEnter(
    navigateToProject: (project: IProject) => void,
): ComposerContextBarCoreProps {
    const { t } = useTranslation(['base']);
    const currentProject = useProjectStore((s) => s.currentProject);
    const projects = useProjectStore((s) => s.projects);
    const projectsLoading = useProjectStore((s) => s.projectsLoading);
    const loadProjects = chatActions.loadProjects;
    const {
        devices,
        loadingDevices,
        deviceProjects,
        loadingProjects,
        refreshDevices,
        loadDeviceProjects,
    } = useRelayDeviceProjects();

    const [activeTab, setActiveTab] = useState<ComposerTabId>(() =>
        currentProject ? tabForProject(currentProject) : ENTER_COMPOSER_DEFAULT_TAB,
    );
    const [fileOpen, setFileOpen] = useState(false);
    const [createDialogOpen, setCreateDialogOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);

    const activeTabDef = enterTabById(activeTab) ?? ENTER_COMPOSER_TABS[0];

    useEffect(() => {
        if (!currentProject) return;
        setActiveTab(tabForProject(currentProject));
    }, [currentProject?.id, currentProject?.backend, currentProject?.deviceId]);

    const projectList = (projects || []) as IProject[];
    const visibleProjects = useMemo(
        () => projectList.filter(activeTabDef.matchProject),
        [projectList, activeTabDef],
    );

    const showRelayDevices = activeTab === 'desktop';

    const loadDeviceGroups = useCallback(async () => {
        const list = await refreshDevices();
        for (const d of list) {
            if (d.online) void loadDeviceProjects(d);
        }
    }, [refreshDevices, loadDeviceProjects]);

    const tabMatches = !!currentProject && activeTabDef.matchProject(currentProject);
    const canPickFiles = tabMatches && currentProject != null;

    const selectProject = useCallback(async (proj: IProject) => {
        const changed = !sameProject(currentProject, proj);
        if (proj.backend === 'desktop') {
            applyProjectRelayScope(proj);
        } else {
            applyProjectBackendScope(proj);
        }
        navigateToProject(proj);
        if (changed) {
            window.dispatchEvent(new CustomEvent('project_changed', { detail: proj }));
        }
    }, [currentProject, navigateToProject]);

    const switchTab = useCallback((tab: ComposerTabId) => {
        setActiveTab(tab);
        const def = enterTabById(tab);
        if (tab === 'desktop') {
            void loadDeviceGroups();
        }
        if (!def || !currentProject || tabForProject(currentProject) === tab) return;
        if (tab === 'cloud') {
            const list = projectList.filter(def.matchProject);
            const next = list.find((p) => p.id === DEFAULT_CHAT_PROJECT_ID) ?? list[0];
            if (next) void selectProject(next);
        }
    }, [currentProject, projectList, loadDeviceGroups, selectProject]);

    const handleCreateProject = useCallback(async ({ name }: { name: string; path?: string }) => {
        return userApi.addProject({
            name,
            description: '',
            storage: 'local',
        });
    }, []);

    const handleProjectCreated = useCallback(async (tagged: IProject) => {
        await loadProjects?.();
        await selectProject(tagged);
    }, [loadProjects, selectProject]);

    const projectLabel = tabMatches && currentProject
        ? currentProject.name
        : t('common.select_project', 'Select project');

    // Distinguish cloud vs relay-desktop projects by icon on the trigger button.
    const projectIcon = tabMatches && currentProject
        ? (currentProject.backend === 'desktop'
            ? (
                <Monitor className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-muted-foreground" />
            )
            : (
                <Cloud className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-muted-foreground" />
            ))
        : null;

    const emptyHint = t('common.no_projects', 'No projects');

    const renderProjectItem = (proj: IProject) => {
        const active = tabMatches && sameProject(currentProject, proj);
        return (
            <button
                type="button"
                key={`${proj.backend || 'local'}:${proj.deviceId || ''}:${proj.id}`}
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

    const menuContent = showRelayDevices ? (
        devices.length === 0 ? (
            <div className="px-2 py-2 text-xs text-muted-foreground">
                {loadingDevices
                    ? t('relay.loading_devices', 'Loading computers...')
                    : t('relay.no_devices', 'No computers connected')}
            </div>
        ) : (
            devices.map((device, index) => (
                <React.Fragment key={`device-${device.deviceId}`}>
                    {index > 0 && <MenuSeparator />}
                    <div className="flex items-center gap-1.5 px-2 pb-0.5 pt-1.5">
                        <Monitor
                            className={cn(
                                'h-3 w-3 shrink-0',
                                device.online ? 'text-green-500' : 'text-gray-300 dark:text-gray-600',
                            )}
                        />
                        <span className="min-w-0 flex-1 truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            {device.deviceName}
                        </span>
                        <span
                            className={cn(
                                'shrink-0 rounded-full px-1.5 text-[9px] leading-4',
                                device.online
                                    ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400'
                                    : 'bg-gray-200 text-gray-400 dark:bg-gray-800 dark:text-gray-500',
                            )}
                        >
                            {device.online ? t('relay.online', 'Online') : t('relay.offline', 'Offline')}
                        </span>
                    </div>
                    {loadingProjects[device.deviceId] ? (
                        <div className="flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            {t('relay.loading_projects', 'Loading projects...')}
                        </div>
                    ) : (deviceProjects[device.deviceId] || []).length === 0 ? (
                        <div className="px-2 py-1.5 text-xs text-muted-foreground">
                            {device.online
                                ? t('relay.no_projects', 'No projects on this computer')
                                : t('relay.device_offline', 'Computer is offline, projects unavailable')}
                        </div>
                    ) : (
                        (deviceProjects[device.deviceId] || []).map((proj) => renderProjectItem(proj))
                    )}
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
            {activeTabDef.create?.enabled && (
                <>
                    <MenuSeparator />
                    <button
                        type="button"
                        onClick={() => {
                            setMenuOpen(false);
                            setCreateDialogOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-accent"
                    >
                        <Plus className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <span className="min-w-0 flex-1 truncate">
                            {t(activeTabDef.create.createLabelKey, 'Create cloud project')}
                        </span>
                    </button>
                </>
            )}
        </>
    );

    const tabStrip: ComposerTabStripItem[] = ENTER_COMPOSER_TABS.map((tab) => ({
        id: tab.id,
        label: tab.id === 'cloud' ? (
            <>
                <Cloud className="h-3 w-3" />
                {t('desk.project_section_cloud', 'Cloud')}
            </>
        ) : (
            <>
                <Monitor className="h-3 w-3" />
                {t('relay.composer_desktop', 'Desktop')}
            </>
        ),
    }));

    const onMenuOpenChange = (open: boolean) => {
        setMenuOpen(open);
        if (open && showRelayDevices) void loadDeviceGroups();
    };

    return {
        tabStrip,
        activeTab,
        onTabChange: switchTab,
        projectLabel,
        projectIcon,
        projectsLoading: !!projectsLoading,
        canPickFiles,
        menuOpen,
        onMenuOpenChange,
        menuContent,
        fileOpen,
        onFileOpenChange: setFileOpen,
        createDialogOpen,
        onCreateDialogOpenChange: setCreateDialogOpen,
        createVariant: 'sandbox',
        createProject: handleCreateProject,
        onProjectCreated: handleProjectCreated,
    };
}