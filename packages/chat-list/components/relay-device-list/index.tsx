import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2, Monitor, RefreshCw, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { revokeRelayDevice, RelayDevice } from 'chat-list/service/relay-scope';
import { useRelayDeviceProjects } from 'chat-list/hook/useRelayDeviceProjects';
import { IProject } from 'chat-list/types/api/user';
import { chatHomePathForProject, joinProjectHomePath } from 'chat-list/utils/chat-project-path';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { useTranslation } from 'react-i18next';

/**
 * 「我的电脑」设备列表（docs 第 6.2/9 节）：展示当前企业账号下已授权的桌面端
 * 设备与在线状态；点击设备展开其本地项目（经 relay 中继拉取），点击项目即
 * 切换执行面到该电脑。手机端未来复用同一组接口（/api/relay/*）。
 */

export default function RelayDeviceList() {
    const { setCurrentProject, currentProject } = useChatState();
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
    // 上一轮轮询的在线状态 / 展开状态（用于检测「离线→在线」恢复事件）
    const prevOnlineRef = useRef<Record<string, boolean>>({});
    const expandedRef = useRef<Record<string, boolean>>({});

    const refresh = useCallback(async () => {
        const list = await refreshDevices();
        // 设备从离线恢复在线时（桌面端重启等），若已展开则自动重新拉取项目，
        // 避免用户需要刷新整个页面才能看到最新项目列表。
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
        // 轻量轮询在线状态（设备上线/下线）
        const timer = setInterval(() => void refresh(), 30_000);
        return () => clearInterval(timer);
    }, [refresh]);

    const toggleDevice = async (device: RelayDevice) => {
        const isOpen = !!expanded[device.deviceId];
        const next = { ...expanded, [device.deviceId]: !isOpen };
        setExpanded(next);
        expandedRef.current = next;
        // 展开时总是重新拉取：桌面端可能刚重启（项目已变化），离线时展示提示
        if (!isOpen) {
            if (device.online) {
                await loadDeviceProjects(device);
            } else {
                setDeviceProjects((prev) => ({ ...prev, [device.deviceId]: [] }));
            }
        }
    };

    const selectDesktopProject = (project: IProject) => {
        // 用切换前的 currentProject 判断是否重复点击同一个电脑端项目
        // （deviceId 由 tagDesktopProjects 统一打在行上，组件作用域里没有 device）
        const isSameProject = currentProject?.backend === 'desktop'
            && currentProject?.deviceId === project.deviceId
            && currentProject?.id === project.id;
        setCurrentProject?.(project);
        window.dispatchEvent(new CustomEvent('project_changed', { detail: project }));
        // URL 必须同步，否则 useProjectUrlSync 会按 URL 里的云端项目把 currentProject
        // 覆盖回来（表现为「切不过去」）。token 统一走 chatHomePathForProject：
        // desktop:<deviceId>:<id>，电脑端的默认项目（id=0）也有自己的 token。
        // 文件树挂在 /p/:token/files 子路由上，只跳 home 永远进不了文件页 ——
        // 这里与云端项目列表（project-list.enter）一致：再次点击当前项目在
        // 聊天 ↔ 文件之间切换。
        const home = chatHomePathForProject(project);
        const filesActive = location.pathname.endsWith('/files');
        navigate(isSameProject && filesActive
            ? home
            : isSameProject ? joinProjectHomePath(home, 'files') : home);
    };

    /** 默认项目名可能取不到（旧版桌面端 + 取配置失败），回落 i18n 标签 */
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

    if (loading && devices.length === 0) {
        return (
            <div className="flex items-center justify-center py-3">
                <Loader2 className="animate-spin h-4 w-4 text-gray-400" />
            </div>
        );
    }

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
