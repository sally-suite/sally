import React, { useCallback, useContext, useEffect, useState } from 'react';
import { Loader2, Cloud, LogOut, Plus, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input } from 'chat-list/components/ui/input';
import { Button } from 'chat-list/components/ui/button';
import { Label } from 'chat-list/components/ui/label';
import { Badge } from 'chat-list/components/ui/badge';
import { cn } from 'chat-list/lib/utils';
import {
  setRemoteBaseUrl,
  setRemoteEmail,
  setRemoteToken,
  setRemoteSources,
} from 'chat-list/local/remote';
import {
  loginRemoteByEmail,
  logoutSource,
  testRemoteServer,
  fetchRemoteSources,
} from 'chat-list/service/auth.remote';
import { UserContext } from 'chat-list/store/userContext';
import type { RemoteSourceInfo } from 'chat-list/local/remote';

interface EnterpriseServerSettingsProps {
  onAuthChange?: () => void;
  className?: string;
}

const SourceStatusBadge = ({ status }: { status: string }) => {
  const active = status === 'active';
  return (
    <Badge
      variant="outline"
      className={cn(
        'text-xs font-normal',
        active
          ? 'text-green-600 dark:text-green-400 border-green-600/40'
          : 'text-destructive border-destructive/40'
      )}
    >
      {active ? 'Active' : 'Error'}
    </Badge>
  );
};

export default function EnterpriseServerSettings({ onAuthChange, className }: EnterpriseServerSettingsProps) {
  const { t } = useTranslation(['base']);
  const { checkUserState } = useContext(UserContext);
  const [sources, setSources] = useState<RemoteSourceInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [loggingOutId, setLoggingOutId] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchRemoteSources();
      const enterprises = list.filter((s) => s.kind === 'enterprise');
      setSources(enterprises);
      setRemoteSources(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const persistUrl = () => {
    const normalized = (baseUrl || '').trim().replace(/\/+$/, '');
    setBaseUrl(normalized);
  };

  const onTest = async () => {
    setError('');
    setLoading(true);
    try {
      persistUrl();
      const ok = await testRemoteServer(baseUrl);
      if (!ok) throw new Error(t('desk.remote_test_failed', 'Could not reach the server'));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const onLogin = async () => {
    setError('');
    setLoading(true);
    try {
      persistUrl();
      // Login is owned by the local desk server (server-side source row); the
      // returned token is cached client-side as the DEFAULT source for direct
      // remote-scope calls.
      const session = await loginRemoteByEmail(baseUrl, email.trim(), password);
      await setRemoteToken(session.token);
      setRemoteBaseUrl(session.url);
      setRemoteEmail(session.email);
      setPassword('');
      setShowAdd(false);
      await refresh();
      // Re-derive auth state from the desk server (no window events).
      void checkUserState();
      onAuthChange?.();
    } catch (e: any) {
      setError(e.message || t('common.enter.invalid_input', 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  const onLogout = async (id: string) => {
    setLoggingOutId(id);
    try {
      await logoutSource(id);
      await refresh();
      // Re-sync the default-source cache: logging out the default source
      // promotes the remaining most-recent source (server side decides).
      void checkUserState();
      onAuthChange?.();
    } finally {
      setLoggingOutId('');
    }
  };

  return (
    <div className={className}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">{t('desk.enterprise_server', 'Enterprise server')}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" className="h-6 w-6 rounded-full" onClick={() => void refresh()}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 rounded-full"
            title={t('desk.add_source', 'Add server')}
            onClick={() => {
              setError('');
              setShowAdd((v) => !v);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        {t(
          'desk.enterprise_server_hint',
          'Connect to your company Sally Enterprise server for cloud projects and shared models.',
        )}
      </p>
      <div className="space-y-2">
        {sources.map((source) => (
          <div key={source.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
            <div className="min-w-0">
              <div className="font-medium truncate" title={source.label}>
                {source.label || source.email || source.baseUrl}
              </div>
              <div className="text-muted-foreground truncate" title={source.baseUrl}>
                {source.email || source.baseUrl}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <SourceStatusBadge status={source.status} />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={loggingOutId === source.id}
                onClick={() => void onLogout(source.id)}
              >
                {loggingOutId === source.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <LogOut className="h-3.5 w-3.5 mr-1" />
                    {t('desk.sign_out_cloud', 'Sign out')}
                  </>
                )}
              </Button>
            </div>
          </div>
        ))}

        {showAdd && (
          <div className="space-y-3 rounded-md border px-3 py-3">
            <div>
              <Label className="text-xs">{t('desk.server_url', 'Server URL')}</Label>
              <Input
                className="mt-1 h-9 text-sm"
                placeholder="https://your-company.example.com"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                onBlur={persistUrl}
              />
            </div>
            <div>
              <Label className="text-xs">{t('common.enter.email_placeholder', 'Email')}</Label>
              <Input
                className="mt-1 h-9 text-sm"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">{t('common.enter.password_placeholder', 'Password')}</Label>
              <Input
                className="mt-1 h-9 text-sm"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={loading || !baseUrl} onClick={onTest}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t('desk.test_connection', 'Test')}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={loading || !baseUrl || !email || !password}
                onClick={onLogin}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t('common.enter.sign_in', 'Sign in')}
              </Button>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    </div>
  );
}
