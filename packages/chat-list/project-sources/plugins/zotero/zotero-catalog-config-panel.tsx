import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { cn } from 'chat-list/lib/utils';
import type { SourceConfigPanelProps } from 'chat-list/project-sources/types';
import {
    zoteroGetConfig,
    zoteroPing,
    zoteroSaveConfig,
} from 'chat-list/service/zotero';

export type ZoteroInstanceConfig = {
    accountReady?: boolean;
    libraryMode?: 'project';
    connectionMode?: 'local' | 'remote';
};

export function isZoteroInstanceConfigReady(config: unknown): boolean {
    if (!config || typeof config !== 'object') return false;
    return (config as ZoteroInstanceConfig).accountReady === true;
}

/** Add-source step: ensure Zotero account is configured before creating the plugin instance. */
export default function ZoteroCatalogConfigPanel(props: SourceConfigPanelProps) {
    const { project, config, onConfigChange } = props;
    const { t } = useTranslation(['zotero', 'base']);
    const projectId = project?.id ?? 0;

    const [loading, setLoading] = useState(true);
    const [mode, setMode] = useState<'local' | 'remote'>('local');
    const [url, setUrl] = useState('http://localhost:23119/api');
    const [userId, setUserId] = useState('');
    const [apiKey, setApiKey] = useState('');
    const [pinging, setPinging] = useState(false);
    const [saving, setSaving] = useState(false);
    const [pingResult, setPingResult] = useState<{ ok: boolean; message: string } | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        void zoteroGetConfig(projectId)
            .then((res) => {
                if (cancelled) return;
                if (res.account) {
                    setMode(res.account.mode);
                    setUrl(res.account.url || 'http://localhost:23119/api');
                    setUserId(res.account.user_id || '');
                    setApiKey(res.account.api_key || '');
                    onConfigChange({
                        accountReady: true,
                        libraryMode: 'project',
                        connectionMode: res.account.mode,
                    } satisfies ZoteroInstanceConfig);
                }
            })
            .catch(() => { /* show setup form */ })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate once per project when dialog opens
    }, [projectId]);

    const markReady = useCallback((connectionMode: 'local' | 'remote') => {
        onConfigChange({
            accountReady: true,
            libraryMode: 'project',
            connectionMode,
        } satisfies ZoteroInstanceConfig);
    }, [onConfigChange]);

    const handlePing = useCallback(async () => {
        setPinging(true);
        setPingResult(null);
        try {
            await zoteroSaveConfig({ mode, url, user_id: userId, api_key: apiKey });
            const res = await zoteroPing();
            const message = res?.totalResults !== undefined
                ? `${t('connection_ok', 'Connection successful')} (${res.totalResults} ${t('items_unit', 'items')})`
                : t('connection_ok', 'Connection successful');
            setPingResult({ ok: true, message });
            markReady(mode);
        } catch (e: unknown) {
            const err = e as { response?: { data?: { message?: string } }; message?: string };
            setPingResult({
                ok: false,
                message: err?.response?.data?.message || err?.message || t('connection_failed', 'Connection failed. Make sure Zotero 7+ is running (local) or credentials are correct (remote).'),
            });
        } finally {
            setPinging(false);
        }
    }, [mode, url, userId, apiKey, t, markReady]);

    const handleSave = useCallback(async () => {
        setSaving(true);
        setPingResult(null);
        try {
            await zoteroSaveConfig({ mode, url, user_id: userId, api_key: apiKey });
            await zoteroPing();
            markReady(mode);
            setPingResult({ ok: true, message: t('config_saved', 'Settings saved') });
        } catch (e: unknown) {
            const err = e as { message?: string };
            setPingResult({ ok: false, message: err?.message || t('save_failed', 'Failed to save settings') });
        } finally {
            setSaving(false);
        }
    }, [mode, url, userId, apiKey, t, markReady]);

    if (loading) {
        return (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                <span className="text-sm">{t('loading', 'Loading...')}</span>
            </div>
        );
    }

    if (isZoteroInstanceConfigReady(config)) {
        const typed = config as ZoteroInstanceConfig;
        return (
            <div className="space-y-3 px-1">
                <div className="flex items-start gap-2 text-sm text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/40 rounded-md px-3 py-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-medium">{t('base:desk.zotero_account_ready', 'Zotero account connected')}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                            {t('base:desk.zotero_link_after_add', 'After adding, open the Zotero source to choose which collection to link to this project.')}
                        </p>
                        {typed.connectionMode && (
                            <p className="text-[11px] text-muted-foreground mt-1">
                                {typed.connectionMode === 'local'
                                    ? t('mode_local', 'Local (Zotero 7+)')
                                    : t('mode_remote', 'Remote (api.zotero.org)')}
                            </p>
                        )}
                    </div>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => onConfigChange({})}
                >
                    {t('base:desk.zotero_reconfigure', 'Change connection')}
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-3 px-1">
            <p className="text-sm text-muted-foreground">
                {t('setup_dialog_desc', 'API keys are account-level: configure once, reuse across projects. Local mode needs no API key.')}
            </p>
            <div className="flex gap-2">
                <Button
                    variant={mode === 'local' ? 'default' : 'outline'}
                    size="sm"
                    className="flex-1 h-8"
                    type="button"
                    onClick={() => setMode('local')}
                >
                    {t('mode_local', 'Local (Zotero 7+)')}
                </Button>
                <Button
                    variant={mode === 'remote' ? 'default' : 'outline'}
                    size="sm"
                    className="flex-1 h-8"
                    type="button"
                    onClick={() => setMode('remote')}
                >
                    {t('mode_remote', 'Remote (api.zotero.org)')}
                </Button>
            </div>
            {mode === 'local' && (
                <div>
                    <label className="text-xs text-muted-foreground block mb-1">
                        {t('url_label', 'Local API URL')}
                    </label>
                    <Input
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        placeholder="http://localhost:23119/api"
                        className="h-8 text-xs"
                    />
                </div>
            )}
            {mode === 'remote' && (
                <>
                    <div>
                        <label className="text-xs text-muted-foreground block mb-1">{t('user_id', 'Zotero User ID')}</label>
                        <Input value={userId} onChange={(e) => setUserId(e.target.value)} className="h-8 text-xs" />
                    </div>
                    <div>
                        <label className="text-xs text-muted-foreground block mb-1">{t('api_key', 'API Key')}</label>
                        <Input
                            type="password"
                            value={apiKey === '__SET__' ? '' : apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            placeholder={apiKey === '__SET__' ? t('api_key_set', 'Configured (leave empty to keep)') : ''}
                            className="h-8 text-xs"
                        />
                    </div>
                </>
            )}
            {pingResult && (
                <div
                    className={cn(
                        'flex items-start gap-1.5 text-xs px-2 py-1.5 rounded',
                        pingResult.ok
                            ? 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950/40'
                            : 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 break-all',
                    )}
                >
                    {pingResult.ok
                        ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        : <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                    <span>{pingResult.message}</span>
                </div>
            )}
            <div className="flex gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" className="h-8 flex-1" onClick={() => void handlePing()} disabled={pinging || saving}>
                    {pinging ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    {t('test_connection', 'Test Connection')}
                </Button>
                <Button type="button" variant="default" size="sm" className="h-8 flex-1" onClick={() => void handleSave()} disabled={pinging || saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {t('save', 'Save')}
                </Button>
            </div>
        </div>
    );
}