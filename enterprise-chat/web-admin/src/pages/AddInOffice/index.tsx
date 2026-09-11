import { Input } from '@/components/ui/input';
import { useTranslation } from 'react-i18next';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import React, { useState, useEffect } from 'react';
import officeManifest from './office-manifest.txt?raw';
import { Apple, Monitor } from 'lucide-react';
import officeMacosScript from './scripts/office-macos.sh.txt?raw';
import officeWindowsScript from './scripts/office-windows.ps1.txt?raw';
import { getConfig } from '@/api/admin';

// Fallback display name for the manifest {site_name} placeholder.
// Must match routes/site.ts DEFAULTS on the server.
const DEFAULT_SITE_NAME = 'Sally Suite';

const manifest = {
  office: officeManifest,
};

/**
 * Normalize the manifest domain input.
 * - Bare hostnames / IPs get an `https://` prefix (Office add-ins require HTTPS).
 * - Trailing slashes are stripped.
 * - Returns null for `http://` input, which Office does not support.
 */
function normalizeHttpsDomain(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (/^http:\/\//i.test(trimmed)) return null;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function Manifest() {
  const { t } = useTranslation('addins');
  const [type, setType] = useState<'office'>('office');
  const [hostname, setHostname] = useState('');
  const [preview, setPreview] = useState('');
  const [httpPort, setHttpPort] = useState(3000);
  const [serverHost, setServerHost] = useState(window.location.origin);
  const [siteName, setSiteName] = useState('');

  // Load the site name from the admin config KV store.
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

  // Discover the HTTP download port from the server at startup.
  // Note: only the manifest/script download channel uses HTTP; the runtime
  // addresses embedded in the manifest are always HTTPS.
  useEffect(() => {
    fetch('/api/server-config')
      .then((r) => r.json())
      .then((config) => {
        setHttpPort(config.httpPort || 3000);
        // Default manifest domain: enterprise-configured https base first,
        // then the current origin upgraded to https when needed.
        if (config.httpsBase) {
          setHostname(config.httpsBase);
        } else if (window.location.protocol === 'https:') {
          setHostname(window.location.origin);
        } else {
          setHostname(`https://${window.location.hostname}`);
        }
      })
      .catch(() => {
        const currentPort = window.location.port ? parseInt(window.location.port, 10) : 0;
        setHttpPort(currentPort || 3000);
        setHostname(
          window.location.protocol === 'https:'
            ? window.location.origin
            : `https://${window.location.hostname}`
        );
      });
  }, []);

  const isHttpInput = /^http:\/\//i.test(hostname.trim());
  const normalizedHostname = normalizeHttpsDomain(hostname);
  const canDownload = !!normalizedHostname && !isHttpInput;

  const buildManifest = (domain: string) =>
    manifest[type]
      .replace(/{hostname}/g, domain)
      .replace(/{site_name}/g, (siteName || '').trim() || DEFAULT_SITE_NAME);

  useEffect(() => {
    const domain = normalizedHostname || hostname || '{hostname}';
    setPreview(buildManifest(domain));
  }, [type, hostname, normalizedHostname, siteName]);

  const handleDownload = () => {
    const domain = normalizeHttpsDomain(hostname);
    if (!domain) return;
    const content = buildManifest(domain);
    const blob = new Blob([content], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manifest.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const addinName = (siteName || '').trim() || DEFAULT_SITE_NAME;

  const downloadOfficeScript = (platform: 'macos' | 'windows') => {
    const input = serverHost.trim().replace(/\/+$/, '');
    const host =
      input.replace(/^https?:\/\//i, '').replace(/:\d+$/, '') || window.location.hostname;

    // The manifest download channel may use HTTP — only the add-in runtime
    // addresses embedded in the manifest must be HTTPS.
    const manifestUrl = /^https:\/\//i.test(input)
      ? `${input}/api/manifest/office-addin.xml`
      : `http://${host}:${httpPort}/api/manifest/office-addin.xml`;

    // Runtime base is always https: use the entered https domain as-is, or
    // upgrade a bare host to https (default port 443).
    const httpsBase = /^https:\/\//i.test(input) ? input : `https://${host}`;

    const template = platform === 'macos' ? officeMacosScript : officeWindowsScript;

    const content = template
      .replace(/__ADDIN_NAME__/g, addinName)
      .replace(/__MANIFEST_URL__/g, manifestUrl)
      .replace(/__HTTPS_BASE__/g, httpsBase);

    const filename =
      platform === 'macos' ? 'install-office-macos.sh' : 'install-office-windows.ps1';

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
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">{t('office.title')}</h1>
        </div>

        {/* Download Script Section */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-blue-800 mb-2">{'\u{1F680}'} {t('office.dlSection')}</h2>
          <p className="text-blue-600 text-sm mb-4">
            {t('office.dlDesc')}
          </p>
          <div className="space-y-2 mb-4">
            <Label htmlFor="server-host">{t('serverHost')}</Label>
            <Input
              id="server-host"
              placeholder={t('serverHostPh')}
              value={serverHost}
              onChange={(e) => setServerHost(e.target.value)}
              className="max-w-md"
            />
            <p className="text-xs text-blue-500">
              {t('defaultHint')}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => downloadOfficeScript('macos')}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Apple className="mr-2 h-4 w-4" />
              {t('office.dlMac')}
            </Button>
            <Button
              onClick={() => downloadOfficeScript('windows')}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Monitor className="mr-2 h-4 w-4" />
              {t('office.dlWin')}
            </Button>
          </div>
          <div className="mt-4 text-sm text-blue-600 space-y-1">
            <p>
              • {t('office.macTip')}{' '}
              <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">
                sudo bash install-office-macos.sh
              </code>
            </p>
            <p>
              • {t('office.winTip')}{' '}
              <code className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">
                .\install-office-windows.ps1
              </code>
            </p>
          </div>
        </div>

        {/* Manual Install Section */}
        <details className="mb-6">
          <summary className="text-lg font-semibold cursor-pointer text-gray-600 hover:text-gray-900">
            {t('office.manual')}
          </summary>

          <div className="flex justify-between items-center mb-4 mt-4">
            <h2 className="text-xl font-bold">{t('office.certTitle')}</h2>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-700 space-y-2">
            <p>{t('office.cert1')}</p>
            <p>{t('office.cert2')}</p>
            <p>{t('office.cert3')}</p>
          </div>


          <div className="flex justify-between items-center mb-4 mt-6">
            <h2 className="text-xl font-bold">{t('office.manifestTitle')}</h2>
          </div>
          <div className="flex flex-col space-y-4">
            <div className="space-y-2">
              <Label>{t('office.chooseClient')}</Label>
              <RadioGroup
                defaultValue="office"
                onValueChange={(value) => setType(value as 'office')}
                className="flex space-x-4"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="office" id="office" />
                  <Label htmlFor="office">Office</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="bg-amber-50 border border-amber-300 rounded-lg p-4">
              <p className="font-semibold text-amber-800">{t('office.httpsWarn')}</p>
              <ul className="mt-1 space-y-1 text-sm text-amber-700 list-disc list-inside">
                <li>{t('office.httpsLi1')}</li>
                <li>{t('office.httpsLi2')}</li>
                <li>{t('office.httpsLi3')}</li>
              </ul>
            </div>

            <div className="space-y-2">
              <Label htmlFor="hostname">{t('hostLabel')}</Label>
              <Input
                id="hostname"
                placeholder={t('hostPh')}
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                onBlur={() => {
                  const normalized = normalizeHttpsDomain(hostname);
                  if (normalized) setHostname(normalized);
                }}
              />
              {isHttpInput && (
                <p className="text-sm text-red-600">
                  {t('httpError')}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>{t('preview')}</Label>
              <Textarea value={preview} readOnly className="min-h-[200px] font-mono" />
            </div>
          </div>

          <div className="py-2">
            <Button onClick={handleDownload} disabled={!canDownload}>
              {t('office.download')}
            </Button>
          </div>
        </details>
      </div>
    </div>
  );
}

