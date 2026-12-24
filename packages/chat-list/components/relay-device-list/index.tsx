import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2, Monitor, RefreshCw, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { revokeRelayDevice, RelayDevice } from 'chat-list/service/relay-scope';
import { useRelayDeviceProjects } from 'chat-list/hook/useRelayDeviceProjects';
import { IProject } from 'chat-list/types/api/user';
import { chatHomePathForProject, joinProjectHomePath, projectHomeWithActiveView } from 'chat-list/utils/chat-project-path';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { resolveTargetLibraryPath } from 'chat-list/project-sources/switch-library-path';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { useTranslation } from 'react-i18next';

/** My Computer relay devices (docs 6.2/9): online status, local projects, execution target. */

interface RelayDeviceListProps {
    /** Drawer mode (mobile): called after selecting a project to close the drawer. */
    onOpen?: (open: boolean) => void;
}

export default function RelayDeviceList({ onOpen }: RelayDeviceListProps) {
    // 切换到桌面中继项目须走 chatActions 包装版（写 localStorage.current_project + relay scope）
    const setCurrentProject = chatActions.setCurrentProject;
    const currentProject = useProjectStore((s) => s.currentProject);
    const { showAlert } = useAlert();
    const { t } = useTranslation(['base']);
    const navigate = useNavigate();
    const location = useLocation();
    const {
        devices,
        loadingDevices: loading,
        deviceProjects,
        setDeviceProjects,
        loadingProjects,
        refreshDevices,
        loadDeviceProjects,
    } = useRelayDeviceProjects();
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const prevOnlineRef = useRef<Record<string, boolean>>({});
    const expandedRef = useRef<Record<string, boolean>>({});

    const refresh = useCallback(async () => {
        const list = await refreshDevices();
        const prev = prevOnlineRef.current;
        prevOnlineRef.current = Object.fromEntries(list.map((d) => [d.deviceId, d.online]));
        for (const d of list) {
            if (d.online && prev[d.deviceId] === false && expandedRef.current[d.deviceId]) {
                void loadDeviceProjects(d);
            }
        }
    }, [refreshDevices, loadDeviceProjects]);

    useEffect(() => {
        void refresh();
        const timer = setInterval(() => void refresh(), 30_000);
        return () => clearInterval(timer);
    }, [refresh]);

    const toggleDevice = async (device: RelayDevice) => {
        const isOpen = !!expanded[device.deviceId];
        const next = { ...expanded, [device.deviceId]: !isOpen };
        setExpanded(next);
        expandedRef.current = next;
        if (!isOpen) {
            if (device.online) {
                await loadDeviceProjects(device);
            } else {
                setDeviceProjects((prev) => ({ ...prev, [device.deviceId]: [] }));
            }
        }
    };

    const selectDesktopProject = (project: IProject) => {
        const isSameProject = currentProject?.backend === 'desktop'
            && currentProject?.deviceId === project.deviceId
            && currentProject?.id === project.id;
        setCurrentProject?.(project);
        window.dispatchEvent(new CustomEvent('project_changed', { detail: project }));
        // Keep URL in sync (useProjectUrlSync); toggle chat ↔ files when re-selecting
        // the same desktop project, keep the current view when switching projects.
        const home = chatHomePathForProject(project);
        const filesActive = location.pathname.endsWith('/files');
        navigate(isSameProject
            ? (filesActive ? home : joinProjectHomePath(home, 'files'))
            : resolveTargetLibraryPath(
                location.pathname,
                home,
                projectRefFromProject(currentProject || undefined),
                projectRefFromProject(project),
            ));
        onOpen?.(false);
    };

    /** Fallback i18n label when default project name is missing */
    const desktopProjectName = (p: IProject) => (
        p.name || (p.isDefault ? t('common.default_project', 'Default Project') : '')
    );

    const revoke = async (device: RelayDevice, e: React.MouseEvent) => {
        e.stopPropagation();
        showAlert({
            title: t('relay.revoke_title', 'Revoke Device'),
            description: t('relay.revoke_confirm', 'Revoke mobile control authorization for "{{deviceName}}"? The desktop must re-authorize to reconnect.', { deviceName: device.deviceName }),
            confirmText: t('relay.revoke_confirm_btn', 'Revoke'),
            cancelText: t('relay.cancel', 'Cancel'),
            onConfirm: async () => {
                try {
                    await revokeRelayDevice(device.deviceId);
                    void refresh();
                } catch (err) {
                    console.error('revoke device failed', err);
                }
            },
        });
    };

    if (devices.length === 0) return null;

    return (
        <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-muted-foreground">
                    {t('relay.devices', 'My Computers')}
                </span>
                <button
                    onClick={(e) => { e.stopPropagation(); void refresh(); }}
                    className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-foreground"
                    title={t('relay.refresh_devices', 'Refresh device status')}
                >
                    <RefreshCw size={12} className={cn(loading && 'animate-spin')} />
                </button>
            </div>
            {devices.map((device) => {
                const isOpen = !!expanded[device.deviceId];
                return (
                    <div key={device.deviceId}>
                        <div
                            onClick={() => void toggleDevice(device)}
                            className={cn(
                                "group flex flex-row items-center gap-2 w-full px-2.5 py-2 rounded-lg text-sm text-left cursor-pointer transition-all duration-150",
                                "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground",
                            )}
                        >
                            {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                            <Monitor size={15} className={cn(
                                "flex-shrink-0",
                                device.online ? 'text-green-500' : 'text-gray-300 dark:text-gray-600',
                            )} />
                            <span className="truncate flex-1">{device.deviceName}</span>
                            <span className={cn(
                                "text-[10px] flex-shrink-0 px-1.5 py-0.5 rounded-full",
                                device.online
                                    ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400'
                                    : 'bg-gray-200 text-gray-400 dark:bg-gray-800 dark:text-gray-500',
                            )}>
                                {device.online ? t('relay.online', 'Online') : t('relay.offline', 'Offline')}
                            </span>
                            <button
                                onClick={(e) => void revoke(device, e)}
                                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/40 text-gray-400"
                                title={t('relay.revoke_device', 'Revoke access')}
                            >
                                <Trash2 size={13} />
                            </button>
                        </div>
                        {isOpen && (
                            <div className="pl-6 flex flex-col gap-0.5">
                                {loadingProjects[device.deviceId] ? (
                                    <div className="flex items-center gap-2 px-2 py-1.5 text-xs text-gray-400">
                                        <Loader2 size={12} className="animate-spin" />
                                        {t('relay.loading_projects', 'Loading projects...')}
                                    </div>
                                ) : (deviceProjects[device.deviceId] || []).length === 0 ? (
                                    <span className="px-2 py-1.5 text-xs text-gray-400 italic">
                                        {device.online
                                            ? t('relay.no_projects', 'No projects on this computer')
                                            : t('relay.device_offline', 'Computer is offline, projects unavailable')}
                                    </span>
                                ) : (
                                    (deviceProjects[device.deviceId] || []).map((p) => {
                                        const active = currentProject?.backend === 'desktop'
                                            && currentProject?.deviceId === device.deviceId
                                            && currentProject?.id === p.id;
                                        return (
                                            <div
                                                key={`${p.id}`}
                                                onClick={() => selectDesktopProject(p)}
                                                className={cn(
                                                    "flex flex-row items-center gap-2 px-2 py-1.5 rounded-md text-xs cursor-pointer transition-all",
                                                    active
                                                        ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground"
                                                        : "text-gray-600 hover:bg-gray-150 dark:text-muted-foreground dark:hover:bg-accent",
                                                )}
                                                title={t('relay.project_tooltip', '{{name}} (runs on {{deviceName}})', { name: desktopProjectName(p), deviceName: device.deviceName })}
                                            >
                                                <span className="truncate flex-1">{desktopProjectName(p)}</span>
                                                <span className="text-[9px] flex-shrink-0 text-gray-400 dark:text-gray-500">
                                                    {t('relay.desktop_tag', 'Desktop')}
                                                </span>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
