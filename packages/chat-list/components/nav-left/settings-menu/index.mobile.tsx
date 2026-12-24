/**
 * Mobile settings menu of the nav drawer: the hamburger trigger opens a
 * bottom sheet (ui/popover → Radix Dialog in mobile builds); Theme and
 * Language rows open their own sheets on top of it — the same pattern as
 * the composer's PlusSheet. Desktop/enterprise builds use index.tsx
 * (native Radix dropdown) instead.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { Check, ChevronRight, Globe2, Monitor, Moon, Settings, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import { useTheme } from '../../theme-provider';
import { useSiteConfig } from 'chat-list/store/siteConfig';
import { languages } from 'chat-list/locales/i18n';
import { openExternal } from 'chat-list/native-bridge';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';

const rowClass =
  'flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-base text-popover-foreground active:bg-accent';

const THEME_OPTIONS = ['light', 'dark', 'system'] as const;
const THEME_FALLBACK = { light: 'Light', dark: 'Dark', system: 'System' } as const;

export const SettingsMenu = () => {
  const { t, i18n } = useTranslation(['base']);
  const { theme, setTheme } = useTheme();
  const { siteConfig } = useSiteConfig();
  const [open, setOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const availableLanguages = useMemo(() => {
    const supported = siteConfig.supportedLanguages ?? [];
    return supported.length > 0
      ? Object.keys(languages).filter((key) => supported.includes(key))
      : Object.keys(languages);
  }, [siteConfig.supportedLanguages]);

  const changeLanguage = useCallback(async (lng: string) => {
    await i18n.changeLanguage(lng);
    window.location.reload();
  }, [i18n]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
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
      </PopoverTrigger>
      <PopoverContent className="w-full p-0">
        <div className="flex flex-col gap-1 px-2 py-2">
          {siteConfig.enableDark && (
            <button type="button" className={rowClass} onClick={() => setThemeOpen(true)}>
              {theme === 'dark' ? (
                <Moon className="h-5 w-5 shrink-0 text-gray-500 dark:text-muted-foreground" />
              ) : theme === 'light' ? (
                <Sun className="h-5 w-5 shrink-0 text-yellow-500" />
              ) : (
                <Monitor className="h-5 w-5 shrink-0 text-gray-500 dark:text-muted-foreground" />
              )}
              <span>{t('common.theme', 'Theme')}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {t(`common.theme_${theme}`, THEME_FALLBACK[theme])}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          )}
          <button type="button" className={rowClass} onClick={() => setLangOpen(true)}>
            <Globe2 className="h-5 w-5 shrink-0 text-gray-500 dark:text-muted-foreground" />
            <span>{t('common.change_language', 'Change Language')}</span>
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
          {!IS_MOBILE_BUILD && (
            <button
              type="button"
              className={rowClass}
              onClick={() => openExternal(`${SHEET_CHAT_SITE}/admin`)}
            >
              <Settings className="h-5 w-5 shrink-0 text-gray-500 dark:text-muted-foreground" />
              <span>{t('common.setting', 'Settings')}</span>
            </button>
          )}
        </div>
      </PopoverContent>

      {/* Theme picker sheet; stacks on top of the still-open settings sheet. */}
      <Popover open={themeOpen} onOpenChange={setThemeOpen}>
        <PopoverContent className="w-full p-0">
          <div className="flex flex-col gap-1 px-2 py-2">
            {THEME_OPTIONS.map((value) => (
              <button
                key={value}
                type="button"
                className={rowClass}
                onClick={() => {
                  setTheme(value);
                  setThemeOpen(false);
                }}
              >
                <span>{t(`common.theme_${value}`, THEME_FALLBACK[value])}</span>
                {theme === value && (
                  <Check className="ml-auto h-4 w-4 shrink-0 text-green-600" />
                )}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      {/* Language picker sheet; stacks on top of the still-open settings sheet. */}
      <Popover open={langOpen} onOpenChange={setLangOpen}>
        <PopoverContent className="w-full p-0">
          <div className="flex max-h-72 flex-col gap-1 overflow-y-auto px-2 py-2">
            {availableLanguages.map((key) => (
              <button
                key={key}
                type="button"
                className={rowClass}
                onClick={() => changeLanguage(key)}
              >
                <span>{(languages as any)[key]?.base?.name || key}</span>
                {i18n.resolvedLanguage === key && (
                  <Check className="ml-auto h-4 w-4 shrink-0 text-green-600" />
                )}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </Popover>
  );
};

export default SettingsMenu;
