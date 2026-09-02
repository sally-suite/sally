import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { navItems } from './nav';
import { getSessionUser, clearSession, request } from '@/api/client';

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
  const user = getSessionUser();
  const [branding, setBranding] = useState({
    name: DEFAULT_SITE_NAME,
    logo: DEFAULT_LOGO,
  });

  useEffect(() => {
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
        <nav className="flex-1 space-y-1 p-2">
          {navItems.map((item) => (
            <NavLink
              key={item.id}
              to={item.path}
              end
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col h-full overflow-hidden">
        <header className="flex h-14 items-center justify-end gap-3 border-b bg-background px-4">
          <span className="text-sm text-muted-foreground">{user?.email || ''}</span>
          <Badge>管理员</Badge>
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
