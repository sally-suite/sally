import { NavLink, Outlet } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { navItems, isNavGroup } from './nav';
import { SUPPORTED_LANGS } from '@/locales/i18n';

const LANG_LABELS: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
};

const DEFAULT_SITE_NAME = 'Sally';

export default function AdminLayout() {
  const { t, i18n } = useTranslation(['layout', 'nav']);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ plugins: true });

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
        <div className="flex h-14 items-center gap-2 border-b px-4">
          <img src="/logo.svg" alt="logo" className="h-6 w-6" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          <span className="font-semibold">{DEFAULT_SITE_NAME}</span>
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
        <header className="flex h-14 items-center justify-end gap-3 border-b bg-background px-4">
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
        </header>
        <main className="flex-1 p-0 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

