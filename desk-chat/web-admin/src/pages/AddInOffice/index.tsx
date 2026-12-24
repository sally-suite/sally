import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck, Unplug, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { request } from '@/api/client';

/**
 * Office 插件管理页（桌面版本地安装流程）。
 * 桌面端架构：HTTP（5893）提供证书 / manifest 下载，HTTPS（5894）为 Add-in 运行时。
 * 安装走服务端 /api/office-addin/install（macOS osascript / Windows UAC 弹窗提权），
 * 不使用企业版的域名/脚本下载逻辑。
 */

interface OfficeStatus {
  platform: string;
  officeApps: string[];
  hasOffice: boolean;
}

export default function AddInOffice() {
  const { t } = useTranslation('addins');
  const [httpPort, setHttpPort] = useState(5893);
  const [httpsPort, setHttpsPort] = useState(5894);
  const [status, setStatus] = useState<OfficeStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/server-config')
      .then((r) => r.json())
      .then((c) => {
        setHttpPort(c.httpPort || 5893);
        setHttpsPort(c.httpsPort || (c.httpPort || 5893) + 1);
      })
      .catch(() => {});
  }, []);

  const loadStatus = () => {
    request<OfficeStatus>('/api/office-addin/status')
      .then(setStatus)
      .catch(() => setStatus(null));
  };

  useEffect(loadStatus, []);

  const runInstall = async () => {
    setBusy(true); setMessage(''); setError('');
    try {
      const res: any = await request('/api/office-addin/install', { method: 'POST', body: {} });
      setMessage(res?.message || t('office.installDone'));
    } catch (e: any) {
      setError(e?.message || t('office.installFailed'));
    } finally { setBusy(false); }
  };

  const runUninstall = async () => {
    setBusy(true); setMessage(''); setError('');
    try {
      const res: any = await request('/api/office-addin/uninstall', { method: 'POST', body: {} });
      setMessage(res?.message || t('office.uninstallDone'));
    } catch (e: any) {
      setError(e?.message || t('office.uninstallFailed'));
    } finally { setBusy(false); }
  };

  const base = `http://localhost:${httpPort}`;

  return (
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <h1 className="text-3xl font-bold tracking-tight">{t('office.title')}</h1>
        <p className="text-muted-foreground mt-1">{t('office.subtitle')}</p>

        {/* 环境检测 */}
        <Card className="mt-6">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-lg">{t('office.statusTitle')}</CardTitle>
            <Button variant="ghost" size="icon" onClick={loadStatus}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="text-sm space-y-1">
            {status ? (
              <>
                <p className="flex items-center gap-2">
                  {status.hasOffice ? (
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                  ) : (
                    <XCircle className="h-4 w-4 text-amber-500" />
                  )}
                  {status.hasOffice
                    ? t('office.officeFound', { apps: status.officeApps.join(', ') })
                    : t('office.officeNotFound')}
                </p>
                <p className="text-muted-foreground">
                  {t('office.platform')}: {status.platform === 'darwin' ? 'macOS' : status.platform === 'win32' ? 'Windows' : status.platform}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">{t('office.statusUnavailable')}</p>
            )}
          </CardContent>
        </Card>

        {/* 自动安装 */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">{'\u{1F680}'} {t('office.autoTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('office.autoDesc')}</p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={runInstall} disabled={busy} className="bg-blue-600 hover:bg-blue-700 text-white">
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
                {t('office.installBtn')}
              </Button>
              <Button onClick={runUninstall} disabled={busy} variant="outline" className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700">
                <Unplug className="mr-2 h-4 w-4" />
                {t('office.uninstallBtn')}
              </Button>
            </div>
            {message && <p className="text-sm text-green-600">{message}</p>}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <p className="text-xs text-muted-foreground">{t('office.autoTip')}</p>
          </CardContent>
        </Card>

        {/* 手动安装 */}
        <details className="mt-6">
          <summary className="text-lg font-semibold cursor-pointer text-muted-foreground hover:text-foreground">
            {t('office.manual')}
          </summary>
          <div className="mt-4 space-y-4">
            <div className="border rounded-lg p-4 space-y-2">
              <h3 className="font-semibold">01 · {t('office.certStep')}</h3>
              <p className="text-sm text-muted-foreground">{t('office.certDesc')}</p>
              <a className="text-sm text-blue-600 underline break-all" href={`${base}/certificates/rootCA.crt`}>
                {base}/certificates/rootCA.crt
              </a>
            </div>
            <div className="border rounded-lg p-4 space-y-2">
              <h3 className="font-semibold">02 · {t('office.manifestStep')}</h3>
              <p className="text-sm text-muted-foreground">{t('office.manifestDesc')}</p>
              <a className="text-sm text-blue-600 underline break-all" href={`${base}/api/manifest/office-addin.xml`} download>
                {base}/api/manifest/office-addin.xml
              </a>
              <p className="text-xs text-muted-foreground">{t('office.httpsNote', { port: httpsPort })}</p>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
