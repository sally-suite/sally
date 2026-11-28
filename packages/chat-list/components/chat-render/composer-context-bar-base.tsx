import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Cloud, Folder, HardDrive, Loader2, Monitor, File, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';
import { useRelayDeviceProjects } from 'chat-list/hook/useRelayDeviceProjects';
import { IProject } from 'chat-list/types/api/user';
import { applyProjectBackendScope, withLocalScope, withRemoteScope, withSourceScope } from 'chat-list/service/backend-scope';
import { applyProjectRelayScope } from 'chat-list/service/relay-scope';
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

type BackendKind = 'local' | 'remote' | 'desktop';

interface ComposerContextBarProps {
    /** Whether to show the Local/Cloud switch. Only true on desk builds with a connected cloud session. */
    showBackendToggle?: boolean;
    /** Desk only: split the Cloud view into one group per enterprise source (like the left sidebar). */
    groupRemoteBySource?: boolean;
    /**
     * Enterprise only: show the Cloud/Desktop switch. The Cloud side is the
     * same-origin enterprise server (projects have no backend field there);
     * the Desktop side lists relay-connected computers and their projects.
     */
    showDeviceToggle?: boolean;
    /**
     * URL/导航驱动的项目切换（desk 与 enter 变体都会传入）。传入后 the bar
     * 不直接写项目 store：先应用 backend/relay 作用域，再交给调用方导航。
     * desk 由 useProjectUrlSync 按 URL 还原项目；enter 由包装组件直接
     * setCurrentProject（桌面项目 URL 非数字，URL 同步无法还原）。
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
        && (a.sourceId || '') === (b.sourceId || '')
        && (a.deviceId || '') === (b.deviceId || '');
}

/**
 * Codex-style row above the composer: local/cloud scope, project list,
 * and a dialog that reuses the project file list to attach files to chat.
 */
export default function ComposerContextBar({ showBackendToggle = false, groupRemoteBySource = false, showDeviceToggle = false, navigateToProject }: ComposerContextBarProps) {
    const { t } = useTranslation(['base']);
    const {
        currentProject,
        setCurrentProject,
        projects,
        projectsLoading,
        loadProjects,
    } = useChatState();
    // Desktop 设备数据（企业端 Desktop 视图用；desk 构建不会触发拉取）
    const {
        devices,
        loadingDevices,
        deviceProjects,
        loadingProjects,
        refreshDevices,
        loadDeviceProjects,
    } = useRelayDeviceProjects();
    const [viewKind, setViewKind] = useState<BackendKind>(
        (currentProject?.backend || 'local') as BackendKind
    );

    // When the scope switches are hidden, the bar always operates in local
    // scope (plain enterprise / desktop without a cloud session).
    const hasScopeToggle = showBackendToggle || showDeviceToggle;
    const activeKind: BackendKind = hasScopeToggle ? viewKind : 'local';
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
    }, [currentProject?.id, currentProject?.backend, currentProject?.deviceId]);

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

    // Desktop 视图（企业端）：下拉内容切换为「设备 → 项目」分组
    const showDeviceGroups = showDeviceToggle && activeKind === 'desktop';

    /** Desktop 视图数据加载：刷新设备列表并为所有在线设备拉取项目 */
    const loadDeviceGroups = useCallback(async () => {
        if (!showDeviceToggle) return;
        const list = await refreshDevices();
        for (const d of list) {
            if (d.online) void loadDeviceProjects(d);
        }
    }, [showDeviceToggle, refreshDevices, loadDeviceProjects]);

    const selectProject = async (proj: IProject) => {
        // URL-driven mode (desk): the router owns the project context. Apply
        // the backend scope immediately so in-flight API calls hit the right
        // server, then navigate — useProjectUrlSync applies the full project
        // (including its lazily resolved folder path).
        if (navigateToProject) {
            const changed = !sameProject(currentProject, proj);
            if (proj.backend === 'desktop') {
                // 桌面项目：切换中继作用域（执行面请求经企业服中继下发到电脑端）
                applyProjectRelayScope(proj);
            } else {
                applyProjectBackendScope(proj);
            }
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
        if (kind === 'desktop') {
            // Desktop 视图没有「默认项目」概念：只切视图，项目由用户从设备分组点选
            void loadDeviceGroups();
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
                // deviceId 参与去重：不同电脑上可能存在同 id 的项目
                key={`${proj.backend || 'local'}:${proj.deviceId || proj.sourceId || ''}:${proj.id}`}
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

                {showDeviceToggle && (
                // 企业端（enter）专用：同源即企业云端（云端项目无 backend 字段，
                // kind 归为 'local'），Desktop 侧列出中继连接的电脑及其项目。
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
                        <Cloud className="h-3 w-3" />
                        {t('desk.project_section_cloud', 'Cloud')}
                    </button>
                    <button
                        type="button"
                        onClick={() => switchKind('desktop')}
                        className={cn(
                            'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                            activeKind === 'desktop'
                                ? 'bg-white text-gray-900 shadow-sm dark:bg-secondary dark:text-foreground'
                                : 'text-gray-500 hover:text-gray-800 dark:text-muted-foreground dark:hover:text-foreground'
                        )}
                    >
                        <Monitor className="h-3 w-3" />
                        {t('relay.composer_desktop', 'Desktop')}
                    </button>
                </div>
                )}

                <DropdownMenu open={menuOpen} onOpenChange={(open) => {
                    setMenuOpen(open);
                    // Desktop 视图每次打开都重新拉取：电脑端可能刚重启，项目已变化
                    if (open && showDeviceGroups) void loadDeviceGroups();
                }}>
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
                        {showDeviceGroups ? (
                            // Desktop 视图：设备分组（设备名 + 在线状态），组下为该电脑的项目
                            devices.length === 0 ? (
                                <div className="px-2 py-2 text-xs text-muted-foreground">
                                    {loadingDevices
                                        ? t('relay.loading_devices', 'Loading computers...')
                                        : t('relay.no_devices', 'No computers connected')}
                                </div>
                            ) : (
                                devices.map((device, index) => (
                                    <React.Fragment key={`device-${device.deviceId}`}>
                                        {index > 0 && <DropdownMenuSeparator />}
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
                        ) : groupedRemote ? (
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

