import React from 'react';
import useUserState from 'chat-list/hook/useUserState';
import { Settings, X, Plus, Check, PanelLeftClose, ChevronLeft, Wand2, Sun, Moon, Monitor, Globe2 } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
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
import { chatPathWithAgent } from 'chat-list/utils/chat-project-path';
import NotificationCenterEnter from 'chat-list/components/notification-center/index';
import { openExternal } from 'chat-list/native-bridge';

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
        currentProject,
    } = useChatState();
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

    const setting = () => {
        // Settings live in the server-side admin console, not in this SPA.
        // In production the backend serves it at the same origin (`/admin`);
        // in dev the frontend runs on its own port, so use the backend base.
        // Native shell: open in system browser via bridge; web fallback uses window.open.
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

                {/* Relay-controlled desktop devices and their local projects */}
                <RelayDeviceList />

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
