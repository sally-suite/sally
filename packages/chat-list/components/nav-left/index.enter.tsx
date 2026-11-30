import React, { useEffect, useState, useCallback } from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { Settings, X, Plus, MessageSquare, Trash2, Check, Loader2, Pin, PanelLeftClose, Wand2, Sun, Moon, Monitor, Globe2 } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { IChatPlugin } from 'chat-list/types/plugin';
import { useLocation, useNavigate } from 'react-router-dom';
import ProjectList from './project-list';
import ServerSwitcher from './server-switcher';
import RelayDeviceList from '../relay-device-list';
import Tooltip from '../tooltip';

import { cn } from 'chat-list/lib/utils';
import { getSessionsPaginated, getSession, deleteSession, saveSession } from 'chat-list/service/session';
import { Session } from 'chat-list/service/session';
import imageStore from 'chat-list/utils/image';
import { useTranslation } from 'react-i18next';
import InviteEarn from '../invite-earn';
import LicenseSetting from '../license-setting';
import LanguageSwitch from '../language-switch';
import { ModeToggle } from '../mode-toggle';
import UpdateNotification from '../update-notification';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { useTheme } from '../theme-provider';
import { useSiteConfig } from 'chat-list/store/siteConfig';
import { languages } from 'chat-list/locales/i18n';
import logo from 'chat-list/assets/icon/logo.png';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { chatHomePath, chatPathWithAgent } from 'chat-list/utils/chat-project-path';
import NotificationCenterEnter from 'chat-list/components/notification-center/index';
import { openExternal } from 'chat-list/native-bridge';

// `__MOBILE_API_BASE__` 只由 webpack.mobile(.dev).config.js 注入，因此它是否被定义
// 等价于「当前是移动端构建」——同款判定见 service/backend-scope.ts。
// 移动端只是云端 Web 的 Capacitor 壳，本机没有管理后台可跳，故其菜单不露出「设置」。
declare const __MOBILE_API_BASE__: string | undefined;
const IS_MOBILE_BUILD = typeof __MOBILE_API_BASE__ !== 'undefined';

interface ILeftNavigationProps {
    onOpen: (open: boolean) => void;
    onToggleCollapse?: () => void;
}

const LeftNavigation = (props: ILeftNavigationProps) => {
    const { onOpen, onToggleCollapse } = props;
    const navigate = useNavigate();
    const location = useLocation();
    const skillsActive = location.pathname === '/skills';
    const { user } = useUserState();
    const { t, i18n } = useTranslation(['base']);
    const { theme, setTheme } = useTheme();
    const { siteConfig } = useSiteConfig();
    const {
        plugin,
        setPlugin,
        resetList,
        messages,
        setMode,
        plugins,
        newChat,
        currentProject,
        setTasks,
        restoreTree,
        setViewMode,
    } = useChatState();

    const platform = (window as any).electronAPI?.platform;
    const [sessions, setSessions] = useState<Session[]>([]);
    const [loadingSessions, setLoadingSessions] = useState(false);

    // ── Load Sessions ──────────────────────────────────────────────────
    const loadSessions = useCallback(async () => {
        if (!user?.email) return;
        setLoadingSessions(true);
        try {
            const result = await getSessionsPaginated(0, 15, currentProject?.id);
            setSessions(result ?? []);
        } catch (e) {
            console.error('nav-left: failed to load sessions', e);
        } finally {
            setLoadingSessions(false);
        }
    }, [currentProject?.id, user?.email]);

    useEffect(() => {
        loadSessions();
    }, [loadSessions, plugin?.conversationId, messages.length]);

    useEffect(() => {
        const handleHistoryChange = () => {
            loadSessions();
        };
        window.addEventListener('chat_history_changed', handleHistoryChange);
        return () => {
            window.removeEventListener('chat_history_changed', handleHistoryChange);
        };
    }, [loadSessions]);

    const handleNewSession = () => {
        newChat?.();
        navigate(chatHomePath(currentProject?.id ?? 0));
        onOpen?.(false);
    };

    const onAgentSelect = (plg: IChatPlugin) => {
        if (plugin) {
            (plugin as any)['messages'] = messages;
        }
        const msgs = (plg as any)['messages'];
        if (msgs) {
            resetList(msgs);
        } else {
            resetList([]);
        }
        setMode(plg.action, 'chat');
        navigate(chatPathWithAgent(currentProject?.id ?? 0, plg.action));
        onOpen?.(false);
    };

    const restoreSession = async (session: Session) => {
        const plg = plugins?.find((p) => p.action === session.agent);
        if (plg) {
            plg.conversationId = session.id;
            setPlugin?.(plg);
            setMode?.(plg.action, 'chat');
        }

        // Always fetch the full session detail before restoring. The list row
        // may carry a stale payload snapshot (taken while a background agent
        // run was still streaming), which would restore in-flight tool cards
        // and truncated replies.
        let full = session;
        try {
            const detail = await getSession(session.id);
            if (detail) full = detail;
        } catch (e) {
            console.error('nav-left: failed to load session detail', e);
        }

        imageStore.load(full.images || {});
        setTasks?.(full.tasks ?? []);
        if (full.tree && restoreTree) {
            // restoreTree 内部会同步线性视图的 messages 和 plugin.memory 到活跃路径
            restoreTree(full.tree, full.messages || [], full.memory || []);
            // setViewMode?.('tree');
        } else {
            // 无树的情况保持原有线性恢复逻辑
            if (plg) {
                plg.memory = full.memory || [];
            }
            resetList(full.messages || []);
        }
        onOpen?.(false);
    };

    const removeSession = async (sessionId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        await deleteSession(sessionId);
        loadSessions();
    };

    const togglePinSession = async (sess: Session, e: React.MouseEvent) => {
        e.stopPropagation();

        // The list entry may be lightweight (preview only). Load the full
        // session before toggling pin so `saveSession` doesn't wipe messages.
        let base = sess;
        const isLightweight = !sess.tree && !sess.memory;
        if (isLightweight) {
            try {
                const detail = await getSession(sess.id);
                if (detail) base = detail;
            } catch (err) {
                console.error('nav-left: failed to load session detail for pin', err);
            }
        }

        // Never re-save a lightweight preview (would wipe messages/tree).
        if (isLightweight && base === sess) return;

        const updated = {
            ...base,
            pinned: !sess.pinned
        };
        await saveSession(updated);
    };

    const setting = () => {
        // Settings live in the server-side admin console, not in this SPA.
        // In production the backend serves it at the same origin (`/admin`);
        // in dev the frontend runs on its own port, so use the backend base.
        // 移动端（Capacitor WebView）没有同源后台，交给 native-bridge：
        // 原生壳里用系统浏览器打开，纯浏览器仿真下退回 window.open。
        openExternal(`${SHEET_CHAT_SITE}/admin`);
        onOpen?.(false);
    };

    const supportedLanguages = siteConfig.supportedLanguages ?? [];
    const availableLanguages = supportedLanguages.length > 0
        ? Object.keys(languages).filter((key) => supportedLanguages.includes(key))
        : Object.keys(languages);

    const changeLanguage = async (lng: string) => {
        await i18n.changeLanguage(lng);
        window.location.reload();
    };

    return (
        <div className="flex flex-col h-full w-full bg-gray-100/90 text-gray-900 dark:bg-background dark:text-foreground">
            {/* Top Header & New Session Button */}
            <div className="px-4 flex-shrink-0 flex flex-col" >
                <div className="flex flex-row justify-between items-center" style={{ WebkitAppRegion: 'drag' as any }}>
                    <div className="flex items-center gap-1">
                        <img src={logo} className='h-6 w-6' alt="loading" />
                        <span className="text-sm font-semibold text-gray-800 tracking-wide dark:text-foreground">Sally</span>
                    </div>
                    <div className="flex items-center gap-0.5">
                        <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <NotificationCenterEnter />
                        </div>
                        <div style={{ WebkitAppRegion: 'no-drag' as any }} onClick={onToggleCollapse} className="group w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors">
                            <PanelLeftClose size={18} className='text-gray-800 dark:text-muted-foreground' />
                        </div>
                        {/* <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <Tooltip tip={t('common.theme', 'Theme')}>
                                <ModeToggle />
                            </Tooltip>
                        </div>
                        <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <Tooltip tip={t('common.change_language', 'Change Language')}>
                                <LanguageSwitch className='mx-0 hover:scale-110 hover:rotate-90 transition-all text-gray-800 dark:text-muted-foreground' />
                            </Tooltip>
                        </div> */}
                        <button
                            style={{ WebkitAppRegion: 'no-drag' as any }}
                            className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 sm:hidden transition-colors dark:hover:bg-accent dark:text-muted-foreground"
                            onClick={() => onOpen?.(false)}
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>
                {/* 企业端（服务器 Profile）切换器：桌面/企业端变体渲染 null，移动端渲染抽屉面板 */}
                <ServerSwitcher />
                <button
                    onClick={handleNewSession}
                    className="flex flex-row items-center justify-center gap-2 w-full h-10 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium rounded-lg text-sm transition-all duration-150 shadow-sm dark:bg-card dark:border-border dark:hover:bg-accent dark:text-foreground dark:shadow-none"
                >
                    <Plus size={16} className="text-gray-500 dark:text-muted-foreground" />
                    <span>{t('base:common.new_chat', 'New Chat')}</span>
                </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-3">

                {/* Agent Menu */}
                {/* <div className="flex flex-col gap-1">
                    <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-muted-foreground">Agents</span>
                    <div className="flex flex-col gap-0.5 mt-1">
                        {plugins.map((item) => {
                            const isActive = plugin?.action === item.action;
                            return (
                                <button
                                    key={item.action}
                                    onClick={() => onAgentSelect(item)}
                                    className={cn(
                                        "flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-left transition-all duration-150 group",
                                        isActive ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                                    )}
                                >
                                    <Avatar icon={item.icon} height={20} width={20} className="transition-transform group-hover:scale-105" />
                                    <span className="truncate flex-1">{item.name}</span>
                                    {isActive && <Check size={14} className="text-primary flex-shrink-0" />}
                                </button>
                            );
                        })}
                    </div>
                </div> */}

                {/* Skills */}
                <div className="flex flex-col gap-1 mt-1">

                    <button
                        onClick={() => {
                            navigate('/skills');
                            onOpen?.(false);
                        }}
                        className={cn(
                            "flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-left transition-all duration-150 group",
                            skillsActive
                                ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground"
                                : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                        )}
                    >
                        <Wand2 size={16} className={cn(
                            "transition-transform group-hover:scale-105",
                            skillsActive ? "text-primary" : "text-gray-400 dark:text-muted-foreground"
                        )} />
                        <span className="truncate flex-1">{t('base:common.skill', 'Skills')}</span>
                        {skillsActive && <Check size={14} className="text-primary flex-shrink-0" />}
                    </button>
                </div>

                {/* My Desktop Devices（relay 受控设备 + 其本地项目） */}
                <RelayDeviceList />

                {/* Project List */}
                <ProjectList onOpen={onOpen} />

                {/* Session List */}
                <div className="flex flex-col gap-1">
                    <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-muted-foreground">
                        {t('common.chat_history', 'Chat History')}
                    </span>
                    <div className="flex flex-col gap-0.5 mt-1">
                        {loadingSessions && sessions.length === 0 ? (
                            <div className="flex items-center justify-center py-4">
                                <Loader2 className="animate-spin h-4 w-4 text-gray-400 dark:text-muted-foreground" />
                            </div>
                        ) : sessions.length === 0 ? (
                            <span className="px-2 py-2 text-xs text-gray-400 italic dark:text-muted-foreground">No history</span>
                        ) : (
                            sessions.map((sess) => {
                                const firstMessage = typeof sess.messages[0]?.content === 'string'
                                    ? sess.messages[0].content
                                    : 'New conversation';
                                const isActive = plugin?.conversationId === sess.id;
                                return (
                                    <div
                                        key={sess.id}
                                        onClick={() => restoreSession(sess)}
                                        className={cn(
                                            "group relative flex flex-row items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-all duration-150",
                                            isActive ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                                        )}
                                    >
                                        <MessageSquare size={13} className="text-gray-400 flex-shrink-0 mt-0.5 dark:text-muted-foreground" />
                                        {sess.pinned ? (
                                            <>
                                                <span className="truncate flex-1 leading-tight">{firstMessage}</span>
                                                <button
                                                    onClick={(e) => togglePinSession(sess, e)}
                                                    className="flex-shrink-0 p-0.5 rounded bg-white/80 hover:bg-gray-200 text-primary dark:bg-card/80 dark:hover:bg-accent transition-all"
                                                    title="Unpin"
                                                >
                                                    <Pin size={12} className="fill-primary rotate-45 dark:fill-primary" />
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <span className="truncate flex-1 leading-tight group-hover:pr-7 transition-all">{firstMessage}</span>
                                                <button
                                                    onClick={(e) => togglePinSession(sess, e)}
                                                    className="absolute right-7 top-1/2 -translate-y-1/2 p-0.5 rounded bg-white/80 hover:bg-gray-200 transition-all dark:bg-card/80 dark:hover:bg-accent opacity-0 group-hover:opacity-100 text-gray-400 hover:text-gray-600 dark:text-muted-foreground dark:hover:text-foreground"
                                                    title="Pin"
                                                >
                                                    <Pin size={12} />
                                                </button>
                                                <button
                                                    onClick={(e) => removeSession(sess.id, e)}
                                                    className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-white/80 hover:bg-red-50 hover:text-red-500 transition-all dark:bg-card/80 dark:hover:bg-red-950/40 text-gray-400 dark:text-muted-foreground"
                                                    title="Delete"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>

            {/* Update Notification */}
            <UpdateNotification />

            {/* Bottom Settings Menu */}
            <div className="flex flex-row items-center p-2 border-t border-gray-200 flex-shrink-0 dark:border-border">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            aria-label={t('common.setting', 'Settings')}
                            title={t('common.setting', 'Settings')}
                            className="group flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-150 hover:text-gray-900 data-[state=open]:bg-gray-200/70 data-[state=open]:text-primary dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground dark:data-[state=open]:bg-accent dark:data-[state=open]:text-primary"
                        >
                            {/* Hamburger → X：上下两条横线移到中间交叉，中间线淡出 */}
                            <span className="relative block h-[10px] w-[14px]">
                                <span className="absolute left-0 top-0 h-[1.5px] w-full rounded-full bg-current transition-all duration-200 ease-out group-data-[state=open]:top-1/2 group-data-[state=open]:-translate-y-1/2 group-data-[state=open]:rotate-45" />
                                <span className="absolute left-0 top-1/2 h-[1.5px] w-full -translate-y-1/2 rounded-full bg-current transition-all duration-200 ease-out group-data-[state=open]:scale-x-0 group-data-[state=open]:opacity-0" />
                                <span className="absolute bottom-0 left-0 h-[1.5px] w-full rounded-full bg-current transition-all duration-200 ease-out group-data-[state=open]:bottom-1/2 group-data-[state=open]:translate-y-1/2 group-data-[state=open]:-rotate-45" />
                            </span>
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" className="w-56 mb-1">
                        {siteConfig.enableDark && (
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger className="gap-2 [&>svg:last-child]:ml-2">
                                    {theme === 'dark' ? (
                                        <Moon size={16} className="text-gray-500 dark:text-muted-foreground" />
                                    ) : theme === 'light' ? (
                                        <Sun size={16} className="text-yellow-500" />
                                    ) : (
                                        <Monitor size={16} className="text-gray-500 dark:text-muted-foreground" />
                                    )}
                                    <span>{t('common.theme', 'Theme')}</span>
                                    <span className="ml-auto text-xs text-muted-foreground">
                                        {theme === 'dark'
                                            ? t('common.theme_dark', 'Dark')
                                            : theme === 'light'
                                                ? t('common.theme_light', 'Light')
                                                : t('common.theme_system', 'System')}
                                    </span>
                                </DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="min-w-[8rem]">
                                    <DropdownMenuRadioGroup
                                        value={theme}
                                        onValueChange={(value) => setTheme(value as 'light' | 'dark' | 'system')}
                                    >
                                        <DropdownMenuRadioItem value="light">
                                            {t('common.theme_light', 'Light')}
                                        </DropdownMenuRadioItem>
                                        <DropdownMenuRadioItem value="dark">
                                            {t('common.theme_dark', 'Dark')}
                                        </DropdownMenuRadioItem>
                                        <DropdownMenuRadioItem value="system">
                                            {t('common.theme_system', 'System')}
                                        </DropdownMenuRadioItem>
                                    </DropdownMenuRadioGroup>
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        )}
                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger className="gap-2">
                                <Globe2 size={16} className="text-gray-500 dark:text-muted-foreground" />
                                <span>{t('common.change_language', 'Change Language')}</span>
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                                <DropdownMenuRadioGroup
                                    value={i18n.resolvedLanguage}
                                    onValueChange={changeLanguage}
                                >
                                    {availableLanguages.map((key) => (
                                        <DropdownMenuRadioItem key={key} value={key}>
                                            {(languages as any)[key]?.base?.name || key}
                                        </DropdownMenuRadioItem>
                                    ))}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuSubContent>
                        </DropdownMenuSub>
                        {!IS_MOBILE_BUILD && (
                            <DropdownMenuItem onSelect={setting} className="gap-2">
                                <Settings size={16} className="text-gray-500 dark:text-muted-foreground" />
                                <span>{t('common.setting', 'Settings')}</span>
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
                <div className="ml-auto flex flex-row items-center">
                    <InviteEarn />
                    <LicenseSetting />
                </div>
            </div>

        </div>
    );
};

export default LeftNavigation;
