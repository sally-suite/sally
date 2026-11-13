import React, { useEffect, useState, useCallback } from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { Settings, X, Plus, MessageSquare, Trash2, Check, Loader2, Pin, PanelLeftClose, Wand2 } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { IChatPlugin } from 'chat-list/types/plugin';
import { useNavigate } from 'react-router-dom';
import ProjectList from './project-list';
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
import logo from 'chat-list/assets/icon/logo.png';
import { chatHomePath, chatPathWithAgent } from 'chat-list/utils/chat-project-path';
import NotificationCenterEnter from 'chat-list/components/notification-center/index';

interface ILeftNavigationProps {
    onOpen: (open: boolean) => void;
    onToggleCollapse?: () => void;
    filePanelOpen?: boolean;
    skillPanelOpen?: boolean;
}

const LeftNavigation = (props: ILeftNavigationProps) => {
    const { onOpen, onToggleCollapse, filePanelOpen, skillPanelOpen } = props;
    const { user } = useUserState();
    const { t } = useTranslation(['base']);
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
    const navigate = useNavigate();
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
        // window.location.href = "/admin/models";
        // onOpen?.(false);
        window.location.href = "/admin";
    };

    return (
        <div className="flex flex-col h-full w-full bg-gray-50 text-gray-900 border-r border-gray-200 dark:bg-black dark:text-slate-100 dark:border-slate-800">
            {/* Top Header & New Session Button */}
            <div className="px-4 flex-shrink-0 flex flex-col" >
                <div className="flex flex-row justify-between items-center" style={{ WebkitAppRegion: 'drag' as any }}>
                    <div className="flex items-center gap-1">
                        <img src={logo} className='h-6 w-6' alt="loading" />
                        <span className="text-sm font-semibold text-gray-800 tracking-wide dark:text-slate-100">Sally</span>
                    </div>
                    <div className="flex items-center gap-0.5">
                        <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <NotificationCenterEnter />
                        </div>
                        <div style={{ WebkitAppRegion: 'no-drag' as any }} onClick={onToggleCollapse} className="group w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors">
                            <PanelLeftClose size={18} className='text-gray-800 dark:text-slate-400' />
                        </div>
                        {/* <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <Tooltip tip={t('common.theme', 'Theme')}>
                                <ModeToggle />
                            </Tooltip>
                        </div>
                        <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <Tooltip tip={t('common.change_language', 'Change Language')}>
                                <LanguageSwitch className='mx-0 hover:scale-110 hover:rotate-90 transition-all text-gray-800 dark:text-slate-400' />
                            </Tooltip>
                        </div> */}
                        <button
                            style={{ WebkitAppRegion: 'no-drag' as any }}
                            className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 sm:hidden transition-colors dark:hover:bg-slate-800 dark:text-slate-400"
                            onClick={() => onOpen?.(false)}
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>
                <button
                    onClick={handleNewSession}
                    className="flex flex-row items-center justify-center gap-2 w-full h-10 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium rounded-lg text-sm transition-all duration-150 shadow-sm dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800 dark:text-slate-100 dark:shadow-none"
                >
                    <Plus size={16} className="text-gray-500 dark:text-slate-400" />
                    <span>{t('base:common.new_chat', 'New Chat')}</span>
                </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-3">

                {/* Agent Menu */}
                {/* <div className="flex flex-col gap-1">
                    <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-slate-500">Agents</span>
                    <div className="flex flex-col gap-0.5 mt-1">
                        {plugins.map((item) => {
                            const isActive = plugin?.action === item.action;
                            return (
                                <button
                                    key={item.action}
                                    onClick={() => onAgentSelect(item)}
                                    className={cn(
                                        "flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-left transition-all duration-150 group",
                                        isActive ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-slate-950 dark:text-slate-100" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                    )}
                                >
                                    <Avatar icon={item.icon} height={20} width={20} className="transition-transform group-hover:scale-105" />
                                    <span className="truncate flex-1">{item.name}</span>
                                    {isActive && <Check size={14} className="text-primary flex-shrink-0 dark:text-cyan-400" />}
                                </button>
                            );
                        })}
                    </div>
                </div> */}

                {/* Skills */}
                <div className="flex flex-col gap-1 mt-1">

                    <button
                        onClick={() => {
                            window.dispatchEvent(new CustomEvent('skill_panel_toggle'));
                            onOpen?.(false);
                        }}
                        className={cn(
                            "flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-left transition-all duration-150 group",
                            skillPanelOpen
                                ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-slate-950 dark:text-slate-100"
                                : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        )}
                    >
                        <Wand2 size={16} className={cn(
                            "transition-transform group-hover:scale-105",
                            skillPanelOpen ? "text-primary dark:text-cyan-400" : "text-gray-400 dark:text-slate-500"
                        )} />
                        <span className="truncate flex-1">{t('base:common.skill', 'Skills')}</span>
                        {skillPanelOpen && <Check size={14} className="text-primary flex-shrink-0 dark:text-cyan-400" />}
                    </button>
                </div>

                {/* Project List */}
                <ProjectList onOpen={onOpen} filePanelOpen={filePanelOpen} />

                {/* Session List */}
                <div className="flex flex-col gap-1">
                    <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-slate-500">
                        {t('common.chat_history', 'Chat History')}
                    </span>
                    <div className="flex flex-col gap-0.5 mt-1">
                        {loadingSessions && sessions.length === 0 ? (
                            <div className="flex items-center justify-center py-4">
                                <Loader2 className="animate-spin h-4 w-4 text-gray-400 dark:text-slate-500" />
                            </div>
                        ) : sessions.length === 0 ? (
                            <span className="px-2 py-2 text-xs text-gray-400 italic dark:text-slate-500">No history</span>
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
                                            isActive ? "bg-gray-200/70 text-gray-900 font-medium dark:bg-slate-950 dark:text-slate-100" : "text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                        )}
                                    >
                                        <MessageSquare size={13} className="text-gray-400 flex-shrink-0 mt-0.5 dark:text-slate-500" />
                                        {sess.pinned ? (
                                            <>
                                                <span className="truncate flex-1 leading-tight">{firstMessage}</span>
                                                <button
                                                    onClick={(e) => togglePinSession(sess, e)}
                                                    className="flex-shrink-0 p-0.5 rounded bg-white/80 hover:bg-gray-200 text-primary dark:text-cyan-400 dark:bg-slate-900/80 dark:hover:bg-slate-700 transition-all"
                                                    title="Unpin"
                                                >
                                                    <Pin size={12} className="fill-primary rotate-45 dark:fill-cyan-400" />
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <span className="truncate flex-1 leading-tight group-hover:pr-7 transition-all">{firstMessage}</span>
                                                <button
                                                    onClick={(e) => togglePinSession(sess, e)}
                                                    className="absolute right-7 top-1/2 -translate-y-1/2 p-0.5 rounded bg-white/80 hover:bg-gray-200 transition-all dark:bg-slate-900/80 dark:hover:bg-slate-700 opacity-0 group-hover:opacity-100 text-gray-400 hover:text-gray-600 dark:text-slate-500 dark:hover:text-slate-300"
                                                    title="Pin"
                                                >
                                                    <Pin size={12} />
                                                </button>
                                                <button
                                                    onClick={(e) => removeSession(sess.id, e)}
                                                    className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-white/80 hover:bg-red-50 hover:text-red-500 transition-all dark:bg-slate-900/80 dark:hover:bg-red-950/40 text-gray-400 dark:text-slate-500"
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

            {/* Bottom Settings Link */}
            <div className="flex flex-row items-center p-2 border-t border-gray-200 flex-shrink-0 dark:border-slate-800">
                <button
                    onClick={setting}
                    className="flex flex-row items-center gap-3 w-full px-2.5 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-150 hover:text-gray-900 text-left transition-all duration-150 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                    <Settings size={18} className="text-gray-500 dark:text-slate-400" />
                    <span>{t('common.setting', 'Settings')}</span>
                </button>
                <InviteEarn />
                <LicenseSetting />
                {/* <Tooltip tip={t('common.change_language', 'Change Language')}>
                    <LanguageSwitch />
                </Tooltip> */}
            </div>

        </div>
    );
};

export default LeftNavigation;
