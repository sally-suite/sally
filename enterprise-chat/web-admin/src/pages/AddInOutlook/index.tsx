import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import outlookManifest from './outlook-manifest.txt?raw';
import { getConfig, saveConfig } from '@/api/admin';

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

/**
 * Extract the bare domain (no protocol, no trailing slash) from an https URL,
 * e.g. `https://www.sally.bot` -> `www.sally.bot`.
 */
function extractDomain(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

// Fallback values shown/used when the admin has not configured them yet.
// Must match routes/site.ts DEFAULTS on the server.
const DEFAULT_CLIENT_ID = 'd421ac7a-557d-40cd-b03f-72e4d3b05b3e';
const DEFAULT_AUTHORITY = 'https://login.microsoftonline.com/common';
// Fallback display name for the manifest {site_name} placeholder.
const DEFAULT_SITE_NAME = 'Sally Suite';

export default function AddInOutlook() {
  const { t } = useTranslation('addins');
  const [hostname, setHostname] = useState('');
  const [siteName, setSiteName] = useState('');
  const [preview, setPreview] = useState('');
  const [clientId, setClientId] = useState('');
  const [authority, setAuthority] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // Discover the default manifest domain from the server at startup.
  useEffect(() => {
    fetch('/api/server-config')
      .then((r) => r.json())
      .then((config) => {
        if (config.httpsBase) {
          setHostname(config.httpsBase);
        } else if (window.location.protocol === 'https:') {
          setHostname(window.location.origin);
        } else {
          setHostname(`https://${window.location.hostname}`);
        }
      })
      .catch(() => {
        setHostname(
          window.location.protocol === 'https:'
            ? window.location.origin
            : `https://${window.location.hostname}`
        );
      });
  }, []);

  // Load the Graph client config and site name from the admin config KV store.
  useEffect(() => {
    (async () => {
      try {
        const [id, auth, name] = await Promise.all([
          getConfig('outlook_graph_client_id'),
          getConfig('outlook_graph_authority'),
          getConfig('site_name'),
        ]);
        setClientId(id?.value || '');
        setAuthority(auth?.value || '');
        setSiteName(name?.value || '');
      } catch {
        // Loading failures keep the fields empty; defaults are used server-side.
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const isHttpInput = /^http:\/\//i.test(hostname.trim());
  const normalizedHostname = normalizeHttpsDomain(hostname);
  const canDownload = !!normalizedHostname && !isHttpInput;

  const buildManifest = (domain: string) =>
    outlookManifest
      .replace(/{hostname}/g, domain)
      .replace(/{domain_name}/g, extractDomain(domain))
      .replace(/{client_id}/g, (clientId || '').trim() || DEFAULT_CLIENT_ID)
      .replace(/{site_name}/g, (siteName || '').trim() || DEFAULT_SITE_NAME);

  useEffect(() => {
    const domain = normalizedHostname || hostname || '{hostname}';
    setPreview(buildManifest(domain));
  }, [hostname, normalizedHostname, siteName, clientId]);

  const handleDownload = () => {
    const domain = normalizeHttpsDomain(hostname);
    if (!domain) return;
    const content = buildManifest(domain);
    const blob = new Blob([content], { type: 'text/xml' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'manifest.xml';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      await saveConfig('outlook_graph_client_id', clientId.trim());
      await saveConfig('outlook_graph_authority', authority.trim());
      toast.success(t('outlook.saved'));
    } catch (err: any) {
      toast.error(err?.message || t('outlook.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col w-full">
      <div className="container mx-auto py-8 max-w-4xl px-4">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">{t('outlook.title')}</h1>
        </div>
        {/* Microsoft Graph configuration */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-blue-800 mb-2">{t('outlook.graphTitle')}</h2>
          <p className="text-blue-600 text-sm mb-4">
            {t('outlook.graphDesc')}
          </p>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="graph-client-id">Graph Client ID</Label>
              <Input
                id="graph-client-id"
                placeholder={DEFAULT_CLIENT_ID}
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="max-w-md font-mono"
                disabled={loading}
              />
              <p className="text-xs text-blue-500">
                {t('outlook.clientIdHint')}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="graph-authority">{t('outlook.authorityLabel')}</Label>
              <Input
                id="graph-authority"
                placeholder={DEFAULT_AUTHORITY}
                value={authority}
                onChange={(e) => setAuthority(e.target.value)}
                className="max-w-md font-mono"
                disabled={loading}
              />
              <p className="text-xs text-blue-500">
                {t('outlook.authorityHint')}
              </p>
            </div>
            <Button onClick={handleSaveConfig} disabled={saving || loading}>
              {saving ? t('outlook.saving') : t('outlook.saveGraph')}
            </Button>
          </div>
        </div>

        {/* Instructions */}
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 mb-6">
          <p className="font-semibold text-amber-800">{t('outlook.usageTitle')}</p>
          <ul className="mt-1 space-y-1 text-sm text-amber-700 list-disc list-inside">
            <li>{t('outlook.usage1')}</li>
            <li>{t('outlook.usage2')}</li>
            <li>
              {t('outlook.usage3')}
            </li>
            <li>{t('outlook.usage4')}</li>
          </ul>
        </div>

        {/* Script install — planned, not available yet */}
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
          <p className="font-semibold text-gray-700">{t('outlook.scriptTitle')}</p>
          <p className="text-sm text-gray-500 mt-1">
            {t('outlook.scriptDesc')}
          </p>
        </div>

        {/* Manifest config & download */}
        <details className="mb-6" open>
          <summary className="text-lg font-semibold cursor-pointer text-gray-600 hover:text-gray-900">
            {t('outlook.manifestSection')}
          </summary>

          <div className="flex justify-between items-center mb-4 mt-4">
            <h2 className="text-xl font-bold">{t('outlook.manifestTitle')}</h2>
          </div>

          <div className="flex flex-col space-y-4">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-700 space-y-2">
              <p>{t('outlook.manifestHint1')}</p>
              <p>{t('outlook.manifestHint2')}</p>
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
              {t('outlook.download')}
            </Button>
          </div>
        </details>

      </div>
    </div>
  );
}
