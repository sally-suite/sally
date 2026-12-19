import React from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { X, Plus, Check, PanelLeftClose, ChevronLeft, Wand2, Cable } from 'lucide-react';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { IChatPlugin } from 'chat-list/types/plugin';
import { useLocation, useNavigate } from 'react-router-dom';
import ProjectList from './project-list';
import ServerSwitcher from './server-switcher';
import RelayDeviceList from '../relay-device-list';
import Tooltip from '../tooltip';

import { cn } from 'chat-list/lib/utils';
import SessionHistoryList from 'chat-list/components/session-history-list';
import { useNewChatSession } from 'chat-list/hook/useNewChatSession';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';
import { useTranslation } from 'react-i18next';
import InviteEarn from '../invite-earn';
import LicenseSetting from '../license-setting';
import LanguageSwitch from '../language-switch';
import { ModeToggle } from '../mode-toggle';
import UpdateNotification from '../update-notification';
import SettingsMenu from './settings-menu';
import logo from 'chat-list/assets/icon/logo.png';
import { chatPathWithAgent } from 'chat-list/utils/chat-project-path';
import NotificationCenterEnter from 'chat-list/components/notification-center/index';

interface ILeftNavigationProps {
    onOpen: (open: boolean) => void;
    onToggleCollapse?: () => void;
    /** Drawer mode: show back arrow to close; omit for panel layout. */
    drawer?: boolean;
}

const LeftNavigation = (props: ILeftNavigationProps) => {
    const { onOpen, onToggleCollapse, drawer = false } = props;
    const navigate = useNavigate();
    const location = useLocation();
    const skillsActive = location.pathname === '/skills';
    const mcpActive = location.pathname === '/mcp';
    const { user } = useUserState();
    const { t } = useTranslation(['base']);
    const plugin = useAgentStore((s) => s.plugin);
    const messages = useSessionStore((s) => s.messages);
    const resetList = useSessionStore((s) => s.resetList);
    const currentProject = useProjectStore((s) => s.currentProject);
    const setMode = chatActions.setMode;
    const handleNewSession = useNewChatSession(() => onOpen?.(false));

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

    return (
        <div className="flex flex-col h-full w-full bg-gray-100/90 text-gray-900 dark:bg-background dark:text-foreground">
            {/* Top Header & New Session Button */}
            <div className="px-4 flex-shrink-0 flex flex-col" >
                <div className="flex flex-row justify-between items-center" style={{ WebkitAppRegion: 'drag' as any }}>
                    <div className="flex items-center gap-1">
                        {drawer && (
                            <button
                                type="button"
                                onClick={() => onOpen?.(false)}
                                aria-label={t('base:common.close', 'Close')}
                                className="-ml-1 flex h-9 w-9 items-center justify-center rounded-lg text-gray-700 active:bg-gray-200 dark:text-foreground dark:active:bg-accent"
                            >
                                <ChevronLeft size={20} />
                            </button>
                        )}
                        <img src={logo} className='h-6 w-6' alt="loading" />
                        <span className="text-sm font-semibold text-gray-800 tracking-wide dark:text-foreground">Sally</span>
                    </div>
                    <div className="flex items-center gap-0.5">
                        <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                            <NotificationCenterEnter />
                        </div>
                        {!drawer && (
                            <div style={{ WebkitAppRegion: 'no-drag' as any }} onClick={onToggleCollapse} className="group w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors">
                                <PanelLeftClose size={18} className='text-gray-800 dark:text-muted-foreground' />
                            </div>
                        )}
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
                        {!drawer && (
                            <button
                                style={{ WebkitAppRegion: 'no-drag' as any }}
                                className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-500 sm:hidden transition-colors dark:hover:bg-accent dark:text-muted-foreground"
                                onClick={() => onOpen?.(false)}
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                </div>
                {/* Server profile switcher — mobile only */}
                <ServerSwitcher />
                {!IS_MOBILE_BUILD && (
                    <button
                        onClick={handleNewSession}
                        className="flex flex-row items-center justify-center gap-2 w-full h-10 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium rounded-lg text-sm transition-all duration-150 shadow-sm dark:bg-card dark:border-border dark:hover:bg-accent dark:text-foreground dark:shadow-none"
                    >
                        <Plus size={16} className="text-gray-500 dark:text-muted-foreground" />
                        <span>{t('base:common.new_chat', 'New Chat')}</span>
                    </button>
                )}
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

                {/* Relay-controlled desktop devices and their local projects */}
                <RelayDeviceList onOpen={onOpen} />

                {/* Project List */}
                <ProjectList onOpen={onOpen} />

                {!IS_MOBILE_BUILD && (
                    <SessionHistoryList onClose={() => onOpen?.(false)} />
                )}
            </div>

            {/* Update Notification */}
            <UpdateNotification />

            {/* Bottom Settings Menu */}
            <div className="flex flex-row items-center p-2 border-t border-gray-200 flex-shrink-0 dark:border-border">
                <SettingsMenu />
                <div className="ml-auto flex flex-row items-center">
                    <InviteEarn />
                    <LicenseSetting />
                </div>
            </div>

        </div>
    );
};

export default LeftNavigation;
