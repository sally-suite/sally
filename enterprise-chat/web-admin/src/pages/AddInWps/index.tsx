import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Check, Apple, Monitor } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import macCmdTemplate from './mac-cmd.txt?raw';
import winCmdTemplate from './win-cmd.txt?raw';
import { getConfig } from '@/api/admin';

// Fallback display name used when the admin has not configured site_name yet.
// Must match routes/site.ts DEFAULTS on the server.
const DEFAULT_SITE_NAME = 'Sally Suite';

const CopyableCode = ({ code }: { code: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="relative group">
      <pre className="p-4 bg-muted rounded-lg overflow-x-auto text-sm font-mono whitespace-pre-wrap break-all">
        <code>{code}</code>
      </pre>
      <Button
        variant="outline"
        size="icon"
        className="absolute top-2 right-2 h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity bg-background/80 backdrop-blur-sm"
        onClick={handleCopy}
      >
        {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
      </Button>
    </div>
  );
};

// ─────────────────────────────────────────────
// WPS 2020+ Tab Content
// ─────────────────────────────────────────────
function Wps2020Tab({
  hostname,
  onHostnameChange,
  pluginName,
}: {
  hostname: string;
  onHostnameChange: (v: string) => void;
  pluginName: string;
}) {
  const { t } = useTranslation('addins');
  const base = /^https?:\/\//i.test(hostname) ? hostname : `http://${hostname}`;
  const macCommand = macCmdTemplate.trim().replace(/https:\/\/www\.sally\.bot/g, base);
  const winCommand = winCmdTemplate.trim().replace(/https:\/\/www\.sally\.bot/g, base);

  const winRunHint = t('wps.winRunHint');
  const restartWpsTip = t('wps.restartTip', { plugin_name: pluginName });

  const downloadScript = (platform: 'macos' | 'windows') => {
    const code = platform === 'macos' ? macCommand : winCommand;
    const filename =
      platform === 'macos' ? 'install-wps-macos.sh' : 'install-wps-windows.bat';
    const header =
      platform === 'macos' ? '#!/bin/bash\nset -e\n\n' : '@echo off\nchcp 65001 > nul\n\n';
    const footer =
      platform === 'macos' ? `\n\necho "${t('wps.doneMsg')}"\n` : '\npause\n';

    const content = header + code + footer;

    const blob = new Blob([content], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col space-y-8">
      {/* Download Script Section */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
        <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F680}'} {t('wps.dlSection')}</h2>
        <p className="text-blue-600 text-sm mb-4">
          {t('wps.dlDesc')}
        </p>
        <div className="space-y-2 mb-4">
          <Label htmlFor="wps-server-host">{t('serverHost')}</Label>
          <Input
            id="wps-server-host"
            placeholder={t('wps.serverHostPh')}
            value={hostname}
            onChange={(e) => onHostnameChange(e.target.value)}
            className="max-w-md"
          />
          <p className="text-xs text-blue-500">
            {t('wps.writeHint')}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => downloadScript('macos')}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Apple className="mr-2 h-4 w-4" />
            {t('wps.dlMac')}
          </Button>
          <Button
            onClick={() => downloadScript('windows')}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Monitor className="mr-2 h-4 w-4" />
            {t('wps.dlWin')}
          </Button>
        </div>
        <div className="mt-4 text-sm text-blue-600 space-y-1">
          <p>
            • {t('wps.macTip')}{' '}
            <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">
              bash install-wps-macos.sh
            </code>
          </p>
          <p>
            • {t('wps.winTip')}{' '}
            <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">
              install-wps-windows.bat
            </code>{' '}
            {t('wps.winTipTail')}
          </p>
        </div>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-xl">{t('wps.onlineTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="hostname" className="text-sm font-semibold text-foreground/80">
              {t('wps.hostLabel')}
            </Label>
            <Input
              id="hostname"
              placeholder={t('wps.serverHostPh')}
              value={hostname}
              onChange={(e) => onHostnameChange(e.target.value)}
              className="max-w-md"
            />
          </div>

          <div className="space-y-2 pt-2 border-t">
            <Label className="text-sm font-semibold text-foreground/80">{t('wps.installLink')}</Label>
            <div className="p-3 bg-secondary/30 rounded-md border text-sm break-all font-mono">
              <a
                className="text-primary hover:underline hover:text-primary/80 transition-colors"
                href={`${base}/wps-doc/entry/publish.html`}
                target="_blank"
                rel="noreferrer"
              >
                {`${base}/wps-doc/entry/publish.html`}
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b">
          <CardTitle className="text-xl">{t('wps.scriptTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-8 py-6">
          <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg text-amber-800 dark:text-amber-200 text-sm">
            <span className="flex-shrink-0 text-lg">💡</span>
            <p>{t('wps.scriptTip')}</p>
          </div>

          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                  01
                </span>
                <h3 className="text-lg font-semibold capitalize">{t('wps.macOsTitle')}</h3>
              </div>
              <p className="text-sm text-muted-foreground ml-10">{t('wps.macCmdHint')}</p>
              <div className="ml-10">
                <CopyableCode code={macCommand} />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                  02
                </span>
                <h3 className="text-lg font-semibold capitalize">Windows (CMD)</h3>
              </div>
              <div className="ml-10 space-y-3">
                <p className="text-sm text-muted-foreground">
                  <span dangerouslySetInnerHTML={{ __html: winRunHint }}></span>
                </p>
                <p className="text-sm">{t('wps.winCmdHint')}</p>
                <CopyableCode code={winCommand} />
              </div>
            </div>
          </div>

          <div className="bg-blue-50 dark:bg-blue-950/40 p-5 rounded-xl border border-blue-100 dark:border-blue-900/50 text-blue-900 dark:text-blue-100 text-sm relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
            <p
              className="leading-relaxed"
              dangerouslySetInnerHTML={{ __html: restartWpsTip }}
            ></p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ─────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────
export default function WpsAddinPage() {
  const { t } = useTranslation('addins');
  const [hostname, setHostname] = useState('http://localhost:3000');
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

  useEffect(() => {
    const hostname = window.location.hostname;
    const port = window.location.port;
    const protocol = window.location.protocol;
    const url = `${protocol}//${hostname}${port ? `:${port}` : ''}`;
    setHostname(url);
  }, []);

  const pluginName = (siteName || '').trim() || DEFAULT_SITE_NAME;

  return (
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t('wps.title')}</h1>
            <p className="text-muted-foreground mt-1">
              {t('wps.subtitle')}
            </p>
          </div>
        </div>
        <Wps2020Tab hostname={hostname} onHostnameChange={setHostname} pluginName={pluginName} />
      </div>
    </div>
  );
}

