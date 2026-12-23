import { NavLink, Outlet } from 'react-router-dom';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, ChevronDown, Monitor, Moon, Sun } from 'lucide-react';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getStoredThemeMode, nextThemeMode, setThemeMode, type ThemeMode } from '@/lib/theme';
import { navItems, isNavGroup } from './nav';
import { SUPPORTED_LANGS } from '@/locales/i18n';

const LANG_LABELS: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
};

const DEFAULT_SITE_NAME = 'Sally';

// macOS Electron 下主窗口使用 hidden 标题栏，红绿灯悬浮在页面左上角，
// 侧边栏顶部需要为其留出空间；Windows / 浏览器不受影响。
const isMacElectron =
  typeof window !== 'undefined' &&
  (window as { electronAPI?: { platform?: string } }).electronAPI?.platform === 'darwin';

// 用于内联设置 -webkit-app-region 的类型转换
const appRegion = (region: 'drag' | 'no-drag') => ({ WebkitAppRegion: region }) as CSSProperties;

export default function AdminLayout() {
  const { t, i18n } = useTranslation(['layout', 'nav']);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ plugins: true });
  // 主题模式与聊天端共用同一个 localStorage key（vite-ui-theme）
  const [themeMode, setThemeModeState] = useState<ThemeMode>(getStoredThemeMode);

  const cycleTheme = () => {
    const next = nextThemeMode(themeMode);
    setThemeMode(next);
    setThemeModeState(next);
  };

  const themeIcon: Record<ThemeMode, ReactNode> = {
    light: <Sun className="h-4 w-4" />,
    dark: <Moon className="h-4 w-4" />,
    system: <Monitor className="h-4 w-4" />,
  };
  const themeLabelKey: Record<ThemeMode, string> = {
    light: 'layout:themeLight',
    dark: 'layout:themeDark',
    system: 'layout:themeSystem',
  };

  const toggleGroup = (id: string) =>
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  // Keep the document title (and <html lang>) in sync with the current language.
  useEffect(() => {
    document.title = `${DEFAULT_SITE_NAME} ${t('layout:titleSuffix')}`;
    document.documentElement.lang = i18n.language === 'en-US' ? 'en' : 'zh-CN';
  }, [i18n.language, t]);

  return (
    <div className="flex h-screen bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-card md:flex">
        <div
          className={`flex h-14 shrink-0 items-center gap-2 border-b px-4 ${isMacElectron ? 'pl-16' : ''}`}
          style={appRegion('drag')}
        >
          <button
            type="button"
            onClick={() => { window.location.href = '/'; }}
            className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={t('layout:backToChat')}
            style={appRegion('no-drag')}
          >
            <img src="/logo.svg" alt="logo" className="h-6 w-6" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            <span className="font-semibold">{DEFAULT_SITE_NAME}</span>
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((entry) =>
            isNavGroup(entry) ? (
              <div key={entry.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(entry.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <span className="flex items-center gap-3">
                    {entry.icon}
                    {t(`nav:${entry.labelKey}`)}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${openGroups[entry.id] ? '' : '-rotate-90'}`}
                  />
                </button>
                {openGroups[entry.id] && (
                  <div className="mt-1 space-y-1">
                    {entry.children.map((child) => (
                      <NavLink
                        key={child.id}
                        to={child.path}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-md pl-6 pr-3 py-2 text-sm transition-colors ${
                            isActive
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                          }`
                        }
                      >
                        {child.icon}
                        {t(`nav:${child.labelKey}`)}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                key={entry.id}
                to={entry.path}
                end
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                  }`
                }
              >
                {entry.icon}
                {t(`nav:${entry.labelKey}`)}
              </NavLink>
            )
          )}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col h-full overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background px-4" style={appRegion('drag')}>
          <button
            type="button"
            onClick={() => { window.location.href = '/'; }}
            className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            style={appRegion('no-drag')}
          >
            <ArrowLeft className="h-4 w-4" />
            {t('layout:backToChat')}
          </button>
          <div className="flex items-center gap-2" style={appRegion('no-drag')}>
            <button
              type="button"
              onClick={cycleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
              title={`${t('layout:theme')} · ${t(themeLabelKey[themeMode])}`}
            >
              {themeIcon[themeMode]}
            </button>
            <Select value={i18n.language} onValueChange={(lng) => i18n.changeLanguage(lng)}>
              <SelectTrigger className="h-8 w-[130px] gap-1 text-sm">
                <Languages className="h-4 w-4 shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGS.map((lng) => (
                  <SelectItem key={lng} value={lng}>
                    {LANG_LABELS[lng] || lng}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </header>
        <main className="flex-1 p-0 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

