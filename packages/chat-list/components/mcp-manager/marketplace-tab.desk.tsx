import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Search, Store, Power, PowerOff } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { useTranslation } from 'react-i18next';
import APIFunction from '@api/index';
import { openUrl } from 'chat-list/utils/common';

interface MarketplaceItem {
  id: string;
  name: string;
  description?: string;
  enabled?: boolean;
  iconUrl?: string;
}

interface TokenField {
  key: string;
  label?: string;
  label_en?: string;
  type?: string;
  placeholder?: string;
}

interface MarketplaceDetail {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  authKind: string;
  authRequired: boolean;
  authWebsite?: string;
  runtime: string;
  authStatus: string;
  serverEnableAllowed?: boolean;
  tokenSchema?: { fields?: TokenField[]; docUrl?: string; docLabel?: string };
}

export function McpMarketplaceTab({
  onChanged,
}: {
  onChanged?: () => void;
}) {
  const { t, i18n } = useTranslation('base');
  const [available, setAvailable] = useState<boolean | null>(null);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<MarketplaceDetail | null>(null);
  const [secretFields, setSecretFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const locale = i18n?.language || 'en';

  const loadList = useCallback(async (q?: string) => {
    setLoading(true);
    setMessage('');
    try {
      const data = await APIFunction.mcpMarketplaceConnectors({
        q: q || '',
        offset: 0,
        limit: 50,
        locale,
      });
      setAvailable(data?.available !== false);
      setItems(data?.items || []);
    } catch (e: any) {
      setMessage(e?.message || 'Failed to load marketplace');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [locale]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const data = await APIFunction.mcpMarketplaceConnectorDetail({ id, locale });
      setDetail(data);
      setSecretFields({});
    } catch (e: any) {
      setMessage(e?.message || 'Failed to load connector');
    }
  }, [locale]);

  useEffect(() => {
  loadList();
    APIFunction.mcpMarketplaceStatus?.()
      .then((s) => setAvailable(s?.available))
      .catch(() => setAvailable(false));
  }, [loadList]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const toggleEnable = async () => {
    if (!detail) return;
    setBusy(true);
    setMessage('');
    try {
      if (detail.enabled) {
        await APIFunction.mcpMarketplaceDisable({ id: detail.id });
      } else {
        await APIFunction.mcpMarketplaceEnable({ id: detail.id });
      }
      await loadDetail(detail.id);
      await loadList(query);
      onChanged?.();
    } catch (e: any) {
      setMessage(e?.message || 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  const saveCredentials = async () => {
    if (!detail) return;
    setBusy(true);
    setMessage('');
    try {
      await APIFunction.mcpMarketplaceCredentials({
        id: detail.id,
        secrets: secretFields,
      });
      await loadDetail(detail.id);
      onChanged?.();
      setMessage(t('mcp.marketplace.credentials_saved', 'Credentials saved.'));
    } catch (e: any) {
      setMessage(e?.message || 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  if (available === false) {
    return (
      <div className="p-4 text-sm text-gray-500 dark:text-slate-400">
        {t(
          'mcp.marketplace.unavailable',
          'Connector marketplace not found. Install Workbuddy marketplace under ~/.workbuddy/connectors-marketplace or set CONNECTORS_MARKETPLACE_PATH.'
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 h-full min-h-0">
      <div className="flex gap-2 items-center">
        <Store className="h-4 w-4 text-gray-500" />
        <span className="text-sm font-medium">{t('mcp.marketplace.title', 'Connector Marketplace')}</span>
      </div>
      <div className="flex gap-2">
        <Input
          className="h-8 text-xs flex-1"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('mcp.marketplace.search', 'Search connectors...')}
          onKeyDown={(e) => e.key === 'Enter' && loadList(query)}
        />
        <Button size="sm" className="h-8" onClick={() => loadList(query)} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        </Button>
      </div>
      <div className="flex gap-3 flex-1 min-h-0 overflow-hidden">
        <div className="w-[42%] overflow-auto border rounded-md dark:border-slate-700 divide-y dark:divide-slate-700">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`w-full text-left p-2 text-xs hover:bg-gray-50 dark:hover:bg-slate-900 ${
                selectedId === item.id ? 'bg-gray-100 dark:bg-slate-800' : ''
              }`}
              onClick={() => setSelectedId(item.id)}
            >
              <div className="flex items-start gap-2">
                {item.iconUrl ? (
                  <img
                    src={item.iconUrl}
                    alt=""
                    className="h-8 w-8 rounded shrink-0 object-contain bg-white dark:bg-slate-950"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : null}
                <div className="min-w-0 flex-1">
              <div className="font-medium dark:text-slate-100">{item.name}</div>
              <div className="text-gray-500 dark:text-slate-400 line-clamp-2 mt-0.5">{item.description}</div>
              {item.enabled && (
                <span className="text-green-600 dark:text-green-400 text-[10px]">
                  {t('mcp.marketplace.enabled', 'Enabled')}
                </span>
              )}
                </div>
              </div>
            </button>
          ))}
          {!loading && items.length === 0 && (
            <div className="p-3 text-xs text-gray-500">{t('mcp.marketplace.no_results', 'No connectors found.')}</div>
          )}
        </div>
        <div className="flex-1 overflow-auto border rounded-md dark:border-slate-700 p-3 space-y-3 text-xs">
          {!detail ? (
            <div className="text-gray-500">{t('mcp.marketplace.select', 'Select a connector to configure.')}</div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <img
                  src={`/api/mcp-marketplace/connectors/${encodeURIComponent(detail.id)}/icon`}
                  alt=""
                  className="h-10 w-10 rounded object-contain bg-white dark:bg-slate-950"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
                <div className="text-sm font-medium dark:text-slate-100">{detail.name}</div>
              </div>
              <p className="text-gray-600 dark:text-slate-400">{detail.description}</p>
              <div className="text-gray-500">
                {t('mcp.marketplace.auth', 'Auth')}: {detail.authKind} · {detail.authStatus}
              </div>
              {detail.serverEnableAllowed === false && (
                <p className="text-amber-700 dark:text-amber-300">
                  {t(
                    'mcp.marketplace.desk_only',
                    'This connector requires the Sally desktop client (CLI/local MCP is not available on the server).'
                  )}
                </p>
              )}
              {detail.authKind === 'cli_delegate' && detail.serverEnableAllowed !== false && (
                <p className="text-amber-700 dark:text-amber-300">
                  {t('mcp.marketplace.cli_only', 'CLI login is desktop-only (not implemented in this build yet).')}
                </p>
              )}
              <Button
                size="sm"
                className="h-8 gap-1"
                disabled={busy || detail.serverEnableAllowed === false}
                onClick={toggleEnable}
              >
                {detail.enabled ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                {detail.enabled
                  ? t('mcp.marketplace.disable', 'Disable')
                  : t('mcp.marketplace.enable', 'Enable')}
              </Button>
              {detail.authRequired && detail.tokenSchema?.fields?.length ? (
                <div className="space-y-2 border-t dark:border-slate-700 pt-2">
                  {detail.tokenSchema.fields.map((field) => (
                    <div key={field.key}>
                      <label className="text-gray-500 block mb-1">
                        {locale.startsWith('zh') ? field.label || field.key : field.label_en || field.label || field.key}
                      </label>
                      <Input
                        type={field.type === 'password' ? 'password' : 'text'}
                        className="h-8"
                        value={secretFields[field.key] || ''}
                        onChange={(e) =>
                          setSecretFields((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                      />
                    </div>
                  ))}
                  {detail.authWebsite && (
                    <button
                      type="button"
                      className="text-blue-600 underline"
                      onClick={() => openUrl(detail.authWebsite!)}
                    >
                      {detail.tokenSchema.docLabel || t('mcp.get_api_key', 'Get API key')}
                    </button>
                  )}
                  <Button size="sm" className="h-8" disabled={busy} onClick={saveCredentials}>
                    {t('common.save', 'Save')}
                  </Button>
                </div>
              ) : null}
            </>
          )}
          {message && <p className="text-gray-600 dark:text-slate-300">{message}</p>}
        </div>
      </div>
    </div>
  );
}