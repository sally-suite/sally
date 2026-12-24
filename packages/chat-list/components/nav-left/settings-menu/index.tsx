/**
 * Bottom-left settings menu of the nav drawer (desktop/enterprise builds):
 * native Radix dropdown anchored above the hamburger trigger. The mobile
 * build resolves to index.mobile.tsx (bottom sheets) instead.
 */
import React from 'react';
import { Moon, Sun, Monitor, Globe2, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
} from 'chat-list/components/ui/dropdown-menu';
import { useTheme } from '../../theme-provider';
import { useSiteConfig } from 'chat-list/store/siteConfig';
import { languages } from 'chat-list/locales/i18n';
import { openExternal } from 'chat-list/native-bridge';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';

export const SettingsMenu = () => {
    const { t, i18n } = useTranslation(['base']);
    const { theme, setTheme } = useTheme();
    const { siteConfig } = useSiteConfig();

    const supportedLanguages = siteConfig.supportedLanguages ?? [];
    const availableLanguages = supportedLanguages.length > 0
        ? Object.keys(languages).filter((key) => supportedLanguages.includes(key))
        : Object.keys(languages);

    const changeLanguage = async (lng: string) => {
        await i18n.changeLanguage(lng);
        window.location.reload();
    };

    // Settings live in the server-side admin console, not in this SPA.
    // Native shell: open in system browser via bridge; web fallback uses window.open.
    const setting = () => {
        openExternal(`${SHEET_CHAT_SITE}/admin`);
    };

    return (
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
                {!IS_MOBILE_BUILD && (
                    <DropdownMenuItem onSelect={setting} className="gap-2">
                        <Settings size={16} className="text-gray-500 dark:text-muted-foreground" />
                        <span>{t('common.setting', 'Settings')}</span>
                    </DropdownMenuItem>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

export default SettingsMenu;
