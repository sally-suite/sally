import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2, Plug, Unplug, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { request } from '@/api/client';

/**
 * WPS 插件管理页（桌面版本地安装流程）。
 * 直接调用服务端 /api/wps-addin/install 写入 publish.xml（macOS / Windows），
 * WPS 2019 可手动注册 jsplugins.xml。不使用企业版的脚本下载逻辑。
 */

interface WpsStatus {
  platform: string;
  wpsInstalled: boolean;
}

export default function AddInWps() {
  const { t } = useTranslation('addins');
  const [httpPort, setHttpPort] = useState(5893);
  const [status, setStatus] = useState<WpsStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/server-config')
      .then((r) => r.json())
      .then((c) => setHttpPort(c.httpPort || 5893))
      .catch(() => {});
  }, []);

  const loadStatus = () => {
    request<WpsStatus>('/api/wps-addin/status')
      .then(setStatus)
      .catch(() => setStatus(null));
  };

  useEffect(loadStatus, []);

  const runInstall = async () => {
    setBusy(true); setMessage(''); setError('');
    try {
      const res: any = await request('/api/wps-addin/install', {
        method: 'POST',
        body: { hostname: `http://localhost:${httpPort}` },
      });
      setMessage(res?.message || t('wps.installDone'));
    } catch (e: any) {
      setError(e?.message || t('wps.installFailed'));
    } finally { setBusy(false); }
  };

  const runUninstall = async () => {
    setBusy(true); setMessage(''); setError('');
    try {
      const res: any = await request('/api/wps-addin/uninstall', {
        method: 'POST',
        body: {},
      });
      setMessage(res?.data?.message || res?.message || t('wps.uninstallDone'));
    } catch (e: any) {
      setError(e?.message || t('wps.uninstallFailed'));
    } finally { setBusy(false); }
  };

  const base = `http://localhost:${httpPort}`;

  return (
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <h1 className="text-3xl font-bold tracking-tight">{t('wps.title')}</h1>
        <p className="text-muted-foreground mt-1">{t('wps.subtitle')}</p>

        {/* 环境检测 */}
        <Card className="mt-6">
          <CardTitle className="text-lg px-6 py-3 flex items-center gap-2">
            {status ? (
              status.wpsInstalled ? (
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              ) : (
                <XCircle className="h-4 w-4 text-amber-500" />
              )
            ) : null}
            {status ? (status.wpsInstalled ? t('wps.wpsFound') : t('wps.wpsNotFound')) : t('wps.statusUnavailable')}
          </CardTitle>
        </Card>

        {/* 一键安装 */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">{'\u{1F680}'} {t('wps.autoTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('wps.autoDesc')}</p>
            <div className="flex items-center gap-3">
              <Button onClick={runInstall} disabled={busy} className="bg-blue-600 hover:bg-blue-700 text-white">
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plug className="mr-2 h-4 w-4" />}
                {t('wps.installBtn')}
              </Button>
              <Button onClick={runUninstall} disabled={busy} variant="outline" className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700">
                <Unplug className="mr-2 h-4 w-4" />
                {t('wps.uninstallBtn')}
              </Button>
            </div>
            {message && <p className="text-sm text-green-600">{message}</p>}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </CardContent>
        </Card>

        {/* WPS 2019 手动注册 */}
        <details className="mt-6">
          <summary className="text-lg font-semibold cursor-pointer text-muted-foreground hover:text-foreground">
            {t('wps.manual')}
          </summary>
          <div className="mt-4 border rounded-lg p-4 space-y-2">
            <h3 className="font-semibold">{t('wps.jspluginsTitle')}</h3>
            <p className="text-sm text-muted-foreground">{t('wps.jspluginsDesc')}</p>
            <code className="block p-3 bg-muted rounded-lg text-sm font-mono break-all">
              {base}/api/wps-addin/jsplugins.xml
            </code>
            <p className="text-xs text-muted-foreground">{t('wps.restartTip')}</p>
          </div>
        </details>
      </div>
    </div>
  );
}
