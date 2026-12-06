import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * OnlyOffice 插件下载页（桌面版）。
 * 服务端 /api/onlyoffice-addin/download 会把 public/only-chat/doc-chat
 * 打包为 zip 并把 {SERVER_URL} 替换为下方填写的地址。
 * 桌面端运行时走本地 HTTPS（默认 https://localhost:5894）。
 */
export default function AddInOnlyOffice() {
  const { t, i18n } = useTranslation('addins');
  const [httpsPort, setHttpsPort] = useState(5894);
  const [serverUrl, setServerUrl] = useState('');

  useEffect(() => {
    fetch('/api/server-config')
      .then((r) => r.json())
      .then((c) => {
        const p = c.httpsPort || (c.httpPort || 5893) + 1;
        setHttpsPort(p);
        setServerUrl(`https://localhost:${p}`);
      })
      .catch(() => setServerUrl('https://localhost:5894'));
  }, []);

  const handleDownload = (ext?: string) => {
    const domain = serverUrl.trim();
    if (!domain) return;
    const query = ext ? `&ext=${ext}` : '';
    window.location.href = `/api/onlyoffice-addin/download?domain=${encodeURIComponent(domain)}${query}`;
  };

  const desktopUrl =
    i18n.language === 'en-US'
      ? 'https://www.onlyoffice.com/download-desktop'
      : 'https://www.onlyoffice.com/zh/download-desktop';

  return (
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <h1 className="text-3xl font-bold tracking-tight">{t('onlyoffice.title')}</h1>
        <p className="text-muted-foreground mt-1">{t('onlyoffice.subtitle')}</p>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">{'\u{1F4E6}'} {t('onlyoffice.dlSection')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('onlyoffice.dlDesc')}</p>
            <div className="space-y-2">
              <Label htmlFor="server-url">{t('onlyoffice.serverUrl')}</Label>
              <Input
                id="server-url"
                placeholder={`https://localhost:${httpsPort}`}
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                className="max-w-md"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => handleDownload('plugin')} disabled={!serverUrl.trim()} className="bg-blue-600 hover:bg-blue-700 text-white">
                <Download className="mr-2 h-4 w-4" />
                {t('onlyoffice.dlPlugin')}
              </Button>
              <Button onClick={() => handleDownload()} disabled={!serverUrl.trim()} className="bg-blue-600 hover:bg-blue-700 text-white">
                <Download className="mr-2 h-4 w-4" />
                {t('onlyoffice.dlZip')}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              {t('onlyoffice.desktopHint')}{' '}
              <a
                href={desktopUrl}
                target="_blank"
                rel="noreferrer"
                className="text-blue-600 hover:underline"
              >
                {t('onlyoffice.desktopLink')}
              </a>
            </p>
          </CardContent>
        </Card>

        <details className="mt-6">
          <summary className="text-lg font-semibold cursor-pointer text-muted-foreground hover:text-foreground">
            {t('onlyoffice.guideTitle')}
          </summary>
          <div className="mt-4 space-y-4 text-sm">
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold mb-2">{t('onlyoffice.clientTitle')}</h3>
              <p className="text-muted-foreground">{t('onlyoffice.clientDesc')}</p>
            </div>
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold mb-2">{t('onlyoffice.serverTitle')}</h3>
              <p className="text-muted-foreground">{t('onlyoffice.serverDesc')}</p>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
