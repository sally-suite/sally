import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Package } from 'lucide-react';
import { getConfig } from '@/api/admin';

// Fallback display name used when the admin has not configured site_name yet.
// Must match routes/site.ts DEFAULTS on the server.
const DEFAULT_SITE_NAME = 'Sally Suite';

export default function AddInOnlyOffice() {
  const { t, i18n } = useTranslation('addins');
  const [serverUrl, setServerUrl] = useState('');
  const [siteName, setSiteName] = useState('');

  // Load the site name from the admin config KV store so i18n copy that
  // references {plugin_name} shows the enterprise-configured name.
  useEffect(() => {
    (async () => {
      try {
        const name = await getConfig('site_name');
        setSiteName(name?.value || '');
      } catch {
        // Loading failure keeps the field empty; the default is used instead.
      }
    })();
  }, []);

  const pluginName = (siteName || '').trim() || DEFAULT_SITE_NAME;

  // Default to the current site origin so the packaged plugin points at the
  // correct domain; the user may edit it before downloading.
  useEffect(() => {
    setServerUrl(window.location.origin);
  }, []);

  const handleDownload = (ext?: string) => {
    const domain = serverUrl.trim() || window.location.origin;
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
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">{t('onlyoffice.title')}</h1>
        </div>

        {/* Download Plugin Section */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F4E6}'} {t('onlyoffice.dlSection')}</h2>
          <p className="text-blue-600 text-sm mb-4">
            {t('onlyoffice.dlDescPre', { plugin_name: pluginName })}{' '}
            <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">index.html</code>{' '}
            {t('onlyoffice.dlDescMid')}{' '}
            <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">config.json</code>
            {t('onlyoffice.dlDescTail')}
          </p>
          <div className="space-y-2 mb-4">
            <Label htmlFor="server-url">{t('serverHost')}</Label>
            <Input
              id="server-url"
              placeholder={t('hostPh')}
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              className="max-w-md"
            />
            <p className="text-xs text-blue-500">
              {t('onlyoffice.packHint')}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => handleDownload()}
              disabled={!serverUrl.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Download className="mr-2 h-4 w-4" />
              {t('onlyoffice.dlZip')}
            </Button>
            <Button
              onClick={() => handleDownload('plugin')}
              disabled={!serverUrl.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Download className="mr-2 h-4 w-4" />
              {t('onlyoffice.dlPlugin')}
            </Button>
          </div>
          <p className="text-sm text-blue-600 mt-4">
            {t('onlyoffice.desktopHint')}{' '}
            <a
              href={desktopUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium underline hover:text-blue-800"
            >
              {t('onlyoffice.desktopLink')}
            </a>
          </p>
        </div>

        {/* Usage Guide */}
        <details className="mb-6">
          <summary className="text-lg font-semibold cursor-pointer text-gray-600 hover:text-gray-900">
            {t('onlyoffice.guideTitle')}
          </summary>

          <div className="mt-4 space-y-6">
            {/* Method 1: OnlyOffice Client (Desktop) */}
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
                <Package className="h-5 w-5 text-blue-600" />
                {t('onlyoffice.clientTitle')}
              </h3>
              <p className="text-sm text-muted-foreground mb-3">
                {t('onlyoffice.clientDesc')}
              </p>
              <ol className="list-decimal list-inside space-y-2 text-sm">
                <li>
                  {t('onlyoffice.clientStep1Pre')}
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">{t('onlyoffice.dlPlugin')}</code>{' '}
                  {t('onlyoffice.clientStep1Post')}
                </li>
                <li>
                  {t('onlyoffice.clientStep2')}
                </li>
                <li>
                  {t('onlyoffice.clientStep3Pre')}
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">.plugin</code>{' '}
                  {t('onlyoffice.clientStep3Post')}
                </li>
                  {t('onlyoffice.clientStep4', { plugin_name: pluginName })}
              </ol>
            </div>

            {/* Method 2: OnlyOffice Document Server */}
            <div className="border rounded-lg p-4">
              <h3 className="font-semibold text-lg mb-3 flex items-center gap-2">
                <Package className="h-5 w-5 text-blue-600" />
                {t('onlyoffice.serverTitle')}
              </h3>
              <p className="text-sm text-muted-foreground mb-3">
                {t('onlyoffice.serverDesc')}
              </p>
              <ol className="list-decimal list-inside space-y-2 text-sm">
                <li>
                  {t('onlyoffice.serverStep1')}
                </li>
                <li>
                  {t('onlyoffice.serverStep2')}
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">
                    /var/www/onlyoffice/documentserver/sdkjs-plugins
                  </code>
                </li>
                <li>
                  {t('onlyoffice.serverStep3')}
                  <code className="font-mono bg-muted px-1.5 py-0.5 rounded">
                    {'{2EAF5639-897A-499F-9E18-BC7849C8005F}'}
                  </code>
                </li>
                <li>{t('onlyoffice.serverStep4', { plugin_name: pluginName })}</li>
              </ol>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
