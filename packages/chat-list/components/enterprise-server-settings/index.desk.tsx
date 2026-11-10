import React, { useContext, useEffect, useState } from 'react';
import { Loader2, Cloud, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input } from 'chat-list/components/ui/input';
import { Button } from 'chat-list/components/ui/button';
import { Label } from 'chat-list/components/ui/label';
import {
  clearRemoteSession,
  getRemoteBaseUrl,
  getRemoteEmail,
  isRemoteAuthenticated,
  setRemoteBaseUrl,
  setRemoteEmail,
  setRemoteToken,
} from 'chat-list/local/remote';
import { loginRemoteByEmail, logoutEnterpriseServer, testRemoteServer } from 'chat-list/service/auth.remote';
import { UserContext } from 'chat-list/store/userContext';

interface EnterpriseServerSettingsProps {
  onAuthChange?: () => void;
  className?: string;
}

export default function EnterpriseServerSettings({ onAuthChange, className }: EnterpriseServerSettingsProps) {
  const { t } = useTranslation(['base']);
  const { checkUserState } = useContext(UserContext);
  const [baseUrl, setBaseUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    setBaseUrl(getRemoteBaseUrl());
    setEmail(getRemoteEmail());
    setAuthed(isRemoteAuthenticated());
  }, []);

  const persistUrl = () => {
    const normalized = (baseUrl || '').trim().replace(/\/+$/, '');
    if (normalized === getRemoteBaseUrl()) return; // no change: skip global refresh
    setRemoteBaseUrl(baseUrl);
    // Re-derive auth state from the desk server (no window events).
    void checkUserState();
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
      // Login is owned by the local desk server (server-side session), the
      // returned token is cached client-side for direct remote-scope calls.
      const session = await loginRemoteByEmail(baseUrl, email.trim(), password);
      await setRemoteToken(session.token);
      setRemoteBaseUrl(session.url);
      setRemoteEmail(session.email);
      setPassword('');
      setAuthed(true);
      // Re-derive auth state from the desk server (no window events).
      void checkUserState();
      onAuthChange?.();
    } catch (e: any) {
      setError(e.message || t('common.enter.invalid_input', 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  const onLogout = async () => {
    await logoutEnterpriseServer();
    clearRemoteSession();
    setAuthed(false);
    setPassword('');
    // Re-derive auth state from the desk server (no window events).
    void checkUserState();
    onAuthChange?.();
  };

  return (
    <div className={className}>
      <div className="flex items-center gap-2 mb-2">
        <Cloud className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-medium">{t('desk.enterprise_server', 'Enterprise server')}</span>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        {t(
          'desk.enterprise_server_hint',
          'Connect to your company Sally Enterprise server for cloud projects and shared models.',
        )}
      </p>
      <div className="space-y-3">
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
        {!authed ? (
          <>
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
          </>
        ) : (
          <div className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
            <span>
              {t('desk.cloud_connected', 'Connected')}: {getRemoteEmail() || email}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={onLogout}>
              <LogOut className="h-3.5 w-3.5 mr-1" />
              {t('desk.sign_out_cloud', 'Sign out')}
            </Button>
          </div>
        )}
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    </div>
  );
}
