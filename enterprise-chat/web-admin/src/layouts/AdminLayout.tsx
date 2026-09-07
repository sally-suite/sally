import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { LogOut, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { navItems, isNavGroup } from './nav';
import { getSessionUser, clearSession, getToken, decodeTokenPayload, request } from '@/api/client';

const DEFAULT_SITE_NAME = 'Sally Enterprise';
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
      document.title = `${name} 管理后台`;
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
                  {entry.label}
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
                  <span className="flex-1 text-left">{entry.label}</span>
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
                        {child.label}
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
          <span className="text-sm text-muted-foreground">{user?.email || ''}</span>
          {user?.isAdmin ? <Badge>管理员</Badge> : null}
          <Button variant="outline" size="sm" onClick={onLogout}>
            <LogOut className="h-4 w-4" />
            退出
          </Button>
        </header>
        <main className="flex-1 p-0 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
