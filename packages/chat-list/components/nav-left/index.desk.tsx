import React, { useEffect, useState, useCallback } from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { Settings, X, Plus, MessageSquare, Trash2, Check, ChevronDown, ChevronRight, Loader2, Pin, PanelLeftClose, Wand2, Cable, Sun, Moon, Monitor, Globe2, Smartphone } from 'lucide-react';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { IChatPlugin } from 'chat-list/types/plugin';
import { useLocation, useNavigate } from 'react-router-dom';
import { chatHomePathForProject, joinProjectHomePath } from 'chat-list/utils/chat-project-path';
import ProjectList from './project-list';
import Tooltip from '../tooltip';
import NotificationCenterDesk from 'chat-list/components/notification-center/index';

import { cn } from 'chat-list/lib/utils';
// NOTE: import the scoped variant resolver ('session' → session.desk.ts in the
// desk build). Importing 'session.enter' here was a leftover from the
// enterprise refactor and routed the nav-left history list to the WRONG
// backend — get_sessions never hit the local desk server.
import { getSessionsPaginated, getSession, deleteSession, saveSession, Session, SubRunInfo } from 'chat-list/service/session';
import { openSubSession } from 'chat-list/service/open-sub-session';
import { useSubRunTree } from 'chat-list/components/session-history-list/use-sub-run-tree';
import { SubRunStatusIcon } from 'chat-list/components/session-history-list/sub-run-status-icon';
import { useSessionRunningIndicator } from 'chat-list/hook/useSessionRunningIndicator';
import imageStore from 'chat-list/utils/image';
import { useTranslation } from 'react-i18next';
import useMacElectron from 'chat-list/hook/useMacElectron';
import InviteEarn from '../invite-earn';
import LicenseSetting from '../license-setting';
import MobileRelaySettings from '../mobile-relay-settings';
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

interface ILeftNavigationProps {
    onOpen: (open: boolean) => void;
    onToggleCollapse?: () => void;
}

const LeftNavigation = (props: ILeftNavigationProps) => {
    const { onOpen, onToggleCollapse } = props;
    const navigate = useNavigate();
    const location = useLocation();
    const skillsActive = location.pathname === '/skills';
    const mcpActive = location.pathname === '/mcp';
    const { user } = useUserState();
    const { t, i18n } = useTranslation(['base']);
    const { theme, setTheme } = useTheme();
    const { siteConfig } = useSiteConfig();
    const plugin = useAgentStore((s) => s.plugin);
    const plugins = useAgentStore((s) => s.plugins);
    const messages = useSessionStore((s) => s.messages);
    const resetList = useSessionStore((s) => s.resetList);
    const currentProject = useProjectStore((s) => s.currentProject);
    const setTasks = useProjectStore((s) => s.setTasks);
    const setPlugin = chatActions.setPlugin;
    const setMode = chatActions.setMode;
    const newChat = chatActions.newChat;
    const restoreTree = chatActions.restoreTree;

    // Home path for the active project (used to keep Skills/Files scoped to it).
    const projectHome = chatHomePathForProject(currentProject || { id: 0, backend: 'local' });

    const platform = (window as any).electronAPI?.platform;
    // Leave space for macOS traffic lights in Electron.
    const isMacElectron = useMacElectron();
    const [sessions, setSessions] = useState<Session[]>([]);
    // Mobile relay settings sheet (docs 14.2 A#12).
    const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
    const [loadingSessions, setLoadingSessions] = useState(false);
    // Sub-agent delegation tree (design §6.6): expandable child-session entries
    // under each parent row — shared hook with the history list.
    const subRunTree = useSubRunTree();
    // 会话「运行中」标记：本地 per-session 实时状态优先，服务端 /statuses
    // 快照兜底（页面刷新后本地 Map 为空），详见 hook 内说明。
    const isSessionRunning = useSessionRunningIndicator(plugin?.conversationId);

    const supportedLanguages = siteConfig.supportedLanguages ?? [];
    const availableLanguages = supportedLanguages.length > 0
        ? Object.keys(languages).filter((key) => supportedLanguages.includes(key))
        : Object.keys(languages);

    const changeLanguage = async (lng: string) => {
        await i18n.changeLanguage(lng);
        window.location.reload();
    };

    // ── Load Sessions ──────────────────────────────────────────────────
    const loadSessions = useCallback(async () => {
        console.log(user);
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
        // Sub-agent delegation: keep expanded parents' child-run lists live.
        subRunTree.refreshExpanded();
    }, [currentProject?.id, user, subRunTree.refreshExpanded]);

    const restoreSubSession = useCallback(async (sess: Session, sub: SubRunInfo) => {
        await openSubSession(sub.childSessionId, sess.agent);
        onOpen?.(false);
    }, [onOpen]);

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
        navigate(projectHome);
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
        navigate(joinProjectHomePath(projectHome, plg.action));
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
        // and truncated replies. The detail endpoint returns the latest
        // server-persisted state.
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
            // restoreTree syncs linear messages and plugin.memory to the active path
            restoreTree(full.tree, full.messages || [], full.memory || []);
            // setViewMode?.('tree');
        } else {
            // No tree: keep legacy linear restore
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
        // window.location.href = "/admin/models";
        // onOpen?.(false);
        // navigate('/admin');
        window.location.href = "/admin";
    };

    return (
        <div className="flex flex-col h-full w-full bg-gray-100/90 text-gray-900 dark:bg-background dark:text-foreground">
            {/* Top Header & New Session Button */}
            <div className="px-3 flex-shrink-0 flex flex-col" >
                <div className="flex flex-row justify-between items-center" style={{ WebkitAppRegion: 'drag' as any }}>
                    <div className={cn('flex items-center gap-1', isMacElectron ? 'pl-16' : '')}>
                        <img src={logo} className='h-6 w-6' alt="loading" />
                        <span className="text-sm font-semibold text-gray-800 tracking-wide dark:text-foreground">Sally</span>
                    </div>
                    <div className="flex items-center gap-0.5 h-10">
                        <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <NotificationCenterDesk />
                        </div>
                        <div style={{ WebkitAppRegion: 'no-drag' as any }} onClick={onToggleCollapse} className="group w-auto border-none px-0 py-3 cursor-pointer hover:text-primary transition-colors hidden sm:flex">
                            <PanelLeftClose size={18} className='text-gray-800 dark:text-muted-foreground' />
                        </div>

                        <button
                            style={{ WebkitAppRegion: 'no-drag' as any }}
                            className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 sm:hidden transition-colors dark:hover:bg-accent dark:text-muted-foreground"
                            onClick={() => onOpen?.(false)}
                        >
                            <X size={16} />
                        </button>
                    </div>

                </div>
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

                {/* Skills & Connectors */}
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

                    <button
                        onClick={() => {
                            navigate('/mcp');
                            onOpen?.(false);
                        }}
                        className={cn(
                            "flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-left transition-all duration-150 group",
                            mcpActive
                                ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground"
                                : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                        )}
                    >
                        <Cable size={16} className={cn(
                            "transition-transform group-hover:scale-105",
                            mcpActive ? "text-primary" : "text-gray-400 dark:text-muted-foreground"
                        )} />
                        <span className="truncate flex-1">{t('base:mcp.label', 'Connectors')}</span>
                        {mcpActive && <Check size={14} className="text-primary flex-shrink-0" />}
                    </button>
                </div>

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
                                const subCount = sess.subCount ?? 0;
                                const isExpanded = subRunTree.expandedIds.includes(sess.id);
                                const subRuns = subRunTree.subRunsByParent[sess.id];
                                const loadingSubRuns = subRunTree.loadingSubRunIds.includes(sess.id);
                                return (
                                    <React.Fragment key={sess.id}>
                                    <div
                                        onClick={() => restoreSession(sess)}
                                        className={cn(
                                            "group relative flex flex-row items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-all duration-150",
                                            isActive ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                                        )}
                                    >
                                        {/* Sub-agent delegation tree: expand chevron only when the session has child runs */}
                                        {subCount > 0 && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    subRunTree.toggleExpanded(sess);
                                                }}
                                                className="flex-shrink-0 p-0.5 rounded text-gray-400 hover:text-gray-600 dark:text-muted-foreground dark:hover:text-foreground transition-colors"
                                                title={t('base:common.sub_runs_toggle', 'Sub-agent runs')}
                                                aria-expanded={isExpanded}
                                            >
                                                {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                            </button>
                                        )}
                                        {/* Agent 运行中标记：本地实时状态优先，服务端兜底（刷新后）；运行中时会话图标替换为旋转 Loading */}
                                        {isSessionRunning(sess.id) ? (
                                            <Loader2 size={13} className="animate-spin text-emerald-500 flex-shrink-0 mt-0.5" />
                                        ) : (
                                            <MessageSquare size={13} className="text-gray-400 flex-shrink-0 mt-0.5 dark:text-muted-foreground" />
                                        )}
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
                                    {isExpanded && (
                                        <div className="ml-7 border-l border-gray-200 dark:border-border pl-1.5 flex flex-col gap-0.5 py-0.5">
                                            {loadingSubRuns && !subRuns ? (
                                                <div className="flex items-center justify-center py-1.5">
                                                    <Loader2 className="animate-spin h-3 w-3 text-gray-400" />
                                                </div>
                                            ) : !subRuns || subRuns.length === 0 ? (
                                                <span className="px-2 py-1 text-[11px] text-gray-400 italic dark:text-muted-foreground">
                                                    {t('base:common.sub_runs_empty', 'No sub-agent runs')}
                                                </span>
                                            ) : (
                                                subRuns.map((sub) => (
                                                    <div
                                                        key={sub.childSessionId}
                                                        onClick={() => restoreSubSession(sess, sub)}
                                                        className={cn(
                                                            "flex flex-row items-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] text-left cursor-pointer transition-colors duration-150",
                                                            plugin?.conversationId === sub.childSessionId
                                                                ? "bg-gray-200/70 text-gray-900 dark:bg-accent dark:text-foreground"
                                                                : "text-gray-500 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                                                        )}
                                                    >
                                                        <SubRunStatusIcon status={sub.status} />
                                                        <span className="truncate flex-1 leading-tight">{sub.task}</span>
                                                        <span className="flex-shrink-0 px-1 py-px rounded bg-gray-200/80 text-[9px] uppercase tracking-wide text-gray-500 dark:bg-accent dark:text-muted-foreground">
                                                            {sub.agent}
                                                        </span>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    )}
                                    </React.Fragment>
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
                            {/* Hamburger → X icon morph */}
                            <span className="relative block h-[10px] w-[14px]">
                                <span className="absolute left-0 top-0 h-[1.5px] w-full rounded-full bg-current transition-all duration-200 ease-out group-data-[state=open]:top-1/2 group-data-[state=open]:-translate-y-1/2 group-data-[state=open]:rotate-45" />
                                <span className="absolute left-0 top-1/2 h-[1.5px] w-full -translate-y-1/2 rounded-full bg-current transition-all duration-200 ease-out group-data-[state=open]:scale-x-0 group-data-[state=open]:opacity-0" />
                                <span className="absolute bottom-0 left-0 h-[1.5px] w-full rounded-full bg-current transition-all duration-200 ease-out group-data-[state=open]:bottom-1/2 group-data-[state=open]:translate-y-1/2 group-data-[state=open]:-rotate-45" />
                            </span>
                        </button>
                    </DropdownMenuTrigger>
                    {/* Narrow on small screens so the right-side submenu
                        (Radix SubContent has no side prop) still fits. */}
                    <DropdownMenuContent side="top" align="start" className="w-44 sm:w-56 mb-1">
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
                        <DropdownMenuItem onSelect={() => setMobileSettingsOpen(true)} className="gap-2">
                            <Smartphone size={16} className="text-gray-500 dark:text-muted-foreground" />
                            <span>{t('relay.mobile_settings', 'Mobile Access')}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={setting} className="gap-2">
                            <Settings size={16} className="text-gray-500 dark:text-muted-foreground" />
                            <span>{t('common.setting', 'Settings')}</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
                <div className="ml-auto flex flex-row items-center">
                    <InviteEarn />
                    <LicenseSetting />
                    <MobileRelaySettings open={mobileSettingsOpen} onOpenChange={setMobileSettingsOpen} />
                </div>
            </div>

        </div>
    );
};

export default LeftNavigation;
