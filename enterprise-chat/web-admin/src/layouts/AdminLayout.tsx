import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { LogOut, ChevronDown, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { navItems, isNavGroup } from './nav';
import { getSessionUser, clearSession, getToken, decodeTokenPayload, request } from '@/api/client';
import { SUPPORTED_LANGS } from '@/locales/i18n';

const LANG_LABELS: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
};

const DEFAULT_SITE_NAME = 'Enterprise';
const DEFAULT_LOGO = '/logo.png';

/**
 * Fetch the public site config (site_name / site_logo) maintained by the
 * admin "站点配置" page. Falls back to the bundled defaults when the request
 * fails or nothing has been configured yet.
 */
async function fetchSiteBranding(): Promise<{ name: string; logo: string }> {
  try {
    const data = await request<{
      site_name?: string;
      site_logo?: string;
    }>('/api/site/config');
    const name = (data?.site_name || '').trim() || DEFAULT_SITE_NAME;
    const logo = (data?.site_logo || '').trim() || DEFAULT_LOGO;
    return { name, logo };
  } catch {
    return { name: DEFAULT_SITE_NAME, logo: DEFAULT_LOGO };
  }
}

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, i18n } = useTranslation(['layout', 'nav']);
  const user = getSessionUser();
  const [branding, setBranding] = useState({
    name: DEFAULT_SITE_NAME,
    logo: DEFAULT_LOGO,
  });
  // Collapsible parent menus; auto-expanded while any child route is active.
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const state: Record<string, boolean> = {};
    for (const entry of navItems) {
      if (isNavGroup(entry)) {
        state[entry.id] = entry.children.some((child) => location.pathname.startsWith(child.path));
      }
    }
    return state;
  });

  useEffect(() => {
    for (const entry of navItems) {
      if (isNavGroup(entry) && entry.children.some((child) => location.pathname.startsWith(child.path))) {
        setExpanded((prev) => (prev[entry.id] ? prev : { ...prev, [entry.id]: true }));
      }
    }
  }, [location.pathname]);

  useEffect(() => {
    // Guard: the admin SPA is admin-only. If the current session token was not
    // issued to an admin (e.g. legacy session), drop it and force re-login.
    const payload = decodeTokenPayload(getToken());
    if (!payload?.isAdmin) {
      clearSession();
      navigate('/login', { replace: true });
      return;
    }
    let cancelled = false;
    fetchSiteBranding().then(({ name, logo }) => {
      if (cancelled) return;
      setBranding({ name, logo });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the document title (and <html lang>) in sync with the current language.
  useEffect(() => {
    document.title = `${branding.name} ${t('layout:titleSuffix')}`;
    document.documentElement.lang = i18n.language === 'en-US' ? 'en' : 'zh-CN';
  }, [branding.name, i18n.language, t]);

  const onLogout = () => {
    clearSession();
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-muted/30 overflow-hidden">
      <aside className="hidden w-60 flex-col border-r bg-background md:flex">
        <div className="flex h-14 items-center gap-2 border-b px-4 font-semibold">
          <img src={branding.logo} alt={branding.name} className="h-7 w-7 shrink-0 rounded object-contain" />
          <span className="truncate">{branding.name}</span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {navItems.map((entry) => {
            if (!isNavGroup(entry)) {
              return (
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
              );
            }
            const isOpen = !!expanded[entry.id];
            return (
              <div key={entry.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  {entry.icon}
                  <span className="flex-1 text-left">{t(`nav:${entry.labelKey}`)}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? '' : '-rotate-90'}`}
                  />
                </button>
                {isOpen && (
                  <div className="space-y-1 border-l border-border pl-3 ml-4">
                    {entry.children.map((child) => (
                      <NavLink
                        key={child.id}
                        to={child.path}
                        end
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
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
            );
          })}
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
          <span className="text-sm text-muted-foreground">{user?.email || ''}</span>
          {user?.isAdmin ? <Badge>{t('layout:admin')}</Badge> : null}
          <Button variant="outline" size="sm" onClick={onLogout}>
            <LogOut className="h-4 w-4" />
            {t('layout:logout')}
          </Button>
        </header>
        <main className="flex-1 p-0 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
