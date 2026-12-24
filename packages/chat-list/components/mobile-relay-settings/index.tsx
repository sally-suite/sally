import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Smartphone, Monitor, X, Copy, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import request from 'chat-list/utils/request';
import { openUrl } from 'chat-list/utils/common';
import { Switch } from 'chat-list/components/ui/switch';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from 'chat-list/components/ui/dialog';

interface RelayStatus {
    enabled: boolean;
    deviceId: string;
    deviceName: string;
    tunnels: Array<{ sourceId: string; label: string; status: string; lastError?: string }>;
    /** Another local desk instance holds the relay tunnel */
    paused?: boolean;
    holder?: { pid: number; since: number } | null;
}

type Translate = (key: string, options?: any) => string;

/** Allow mobile control relay (docs 6.2). */
function RelayTunnelSettings({ isZh }: { isZh: boolean }) {
    const { t } = useTranslation('base');
    const [status, setStatus] = useState<RelayStatus | null>(null);
    const [saving, setSaving] = useState(false);
    const [linkCopied, setLinkCopied] = useState(false);

    const deployDocsUrl = isZh
        ? 'https://sallybot.cn/offline-deployment/overview'
        : 'https://www.sally.bot/offline-deployment/overview';
    const copySourceUrl = async () => {
        try {
            await navigator.clipboard.writeText(deployDocsUrl);
            setLinkCopied(true);
            setTimeout(() => setLinkCopied(false), 2000);
        } catch {
            // clipboard unavailable, ignore
        }
    };

    const load = async () => {
        try {
            const res: any = await request.get('/api/relay/status', { useLocalScope: true } as any);
            if (res) setStatus(res);
        } catch (e) {
            console.error('failed to load relay status', e);
        }
    };

    useEffect(() => { void load(); }, []);

    const toggleEnabled = async (enabled: boolean) => {
        setSaving(true);
        try {
            const res: any = await request.post('/api/relay/enabled', { enabled }, { useLocalScope: true } as any);
            if (res) setStatus(res);
        } catch (e) {
            console.error('failed to toggle relay', e);
        } finally {
            setSaving(false);
        }
    };

    const online = (status?.tunnels || []).filter((tun) => tun.status === 'online').length;
    const connectedEnterprise = (status?.tunnels || []).length > 0;

    return (
        <div className="rounded-lg border border-gray-100 dark:border-border px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-gray-900 dark:text-foreground">
                    {t('relay.allow_mobile_control', 'Allow Mobile Control')}
                </div>
                <Switch
                    checked={!!status?.enabled}
                    disabled={saving || !status}
                    onCheckedChange={(checked) => void toggleEnabled(checked)}
                />
            </div>
            <div className="text-xs text-gray-500 dark:text-muted-foreground leading-relaxed">
                {t('relay.allow_mobile_control_desc', 'When enabled, this machine connects outbound to the enterprise server as a controlled device; mobile and enterprise web clients under the same account can access its projects remotely. Off by default.')}
            </div>
            {status?.enabled && (
                <div className="text-xs text-gray-500 dark:text-muted-foreground">
                    {status.paused
                        ? t('relay.paused_by_other_instance', {
                            pid: status.holder?.pid ?? '-',
                            defaultValue: 'Relay tunnels are held by another desktop instance on this machine (pid {{pid}}); this window will not connect. Quit the older instance and retry.',
                        })
                        : connectedEnterprise
                            ? t('relay.tunnels_online', {
                                online,
                                total: status.tunnels.length,
                                device: status.deviceName,
                                defaultValue: 'Connected, {{online}}/{{total}} tunnel(s) online (device: {{device}})',
                            })
                            : t('relay.no_enterprise_server', 'No enterprise server connected yet.')}
                </div>
            )}
            <div className="border-t border-gray-100 dark:border-border pt-2 text-xs text-gray-400 dark:text-muted-foreground leading-relaxed">
                <p>
                    {t('relay.enterprise_oss_hint', 'Remote control requires an enterprise server. Sally Enterprise is available for download and self-hosting — send the deployment guide to your IT team.')}
                </p>
                <div className="flex items-center justify-between gap-2 mt-1">
                    <span
                        className="text-primary cursor-pointer hover:underline truncate"
                        title={deployDocsUrl}
                        onClick={() => openUrl(deployDocsUrl)}
                    >
                        {deployDocsUrl.replace('https://', '')}
                    </span>
                    <button
                        className="flex-shrink-0 inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-foreground transition-colors"
                        onClick={copySourceUrl}
                    >
                        {linkCopied
                            ? <Check className="w-3 h-3 text-emerald-500" />
                            : <Copy className="w-3 h-3" />}
                        {linkCopied ? t('license.copied', 'Copied') : t('license.copy_link', 'Copy')}
                    </button>
                </div>
            </div>
        </div>
    );
}

interface RelayActivityClient {
    ip?: string;
    userAgent?: string;
    requests?: number;
    lastAt?: string;
    lastPath?: string;
    methods?: string[];
}

interface RelayActivitySource {
    sourceId: string;
    label: string;
    ok: boolean;
    error?: string;
    devices: Array<{ deviceId: string; deviceName: string; revoked?: boolean; clients?: RelayActivityClient[] }>;
}

function describeClient(userAgent: string, t: Translate): string {
    const ua = userAgent || '';
    if (!ua) return t('relay.unknown_client');
    const os = /iPhone|iPad|iPod|CPU.*OS/i.test(ua)
        ? t('relay.client_ios')
        : /Android/i.test(ua) ? t('relay.client_android') : '';
    const shell = /Capacitor/i.test(ua)
        ? t('relay.client_mobile_app')
        : /Electron/i.test(ua)
            ? t('relay.client_desktop_app')
            : /;( *wv *)|Mobile Safari/i.test(ua) && os
                ? t('relay.client_mobile_browser')
                : '';
    if (os || shell) {
        const parts = [os, shell].filter(Boolean);
        return `${parts.join(' ')}${ua.includes('iPad') ? t('relay.ipad_suffix') : ''}`;
    }
    if (/^(curl|Wget|Go-http-client|node|okhttp|Python-urllib)/i.test(ua.trim())) {
        return t('relay.client_cli', { ua: ua.trim().split(/[\s/]/)[0] });
    }
    const browser = /Edg\//i.test(ua) ? 'Edge'
        : /OPR\//i.test(ua) ? 'Opera'
            : /Chrome\//i.test(ua) ? 'Chrome'
                : /Firefox\//i.test(ua) ? 'Firefox'
                    : /Safari\//i.test(ua) ? 'Safari' : '';
    if (browser) return t('relay.client_browser', { browser });
    return ua.slice(0, 40);
}

function timeAgo(iso: string, t: Translate): string {
    const time = new Date(iso).getTime();
    if (!Number.isFinite(time)) return '';
    const min = Math.floor((Date.now() - time) / 60_000);
    if (min < 1) return t('relay.just_now');
    if (min < 60) return t('relay.minutes_ago', { n: min });
    const hr = Math.floor(min / 60);
    if (hr < 24) return t('relay.hours_ago', { n: hr });
    const day = Math.floor(hr / 24);
    if (day < 30) return t('relay.days_ago', { n: day });
    return new Date(time).toLocaleDateString();
}

/** Relay access log (docs 6.2 / 14.2 A#2). */
function RelayActivitySettings({ isZh }: { isZh: boolean }) {
    const { t } = useTranslation('base');
    const [sources, setSources] = useState<RelayActivitySource[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const load = async () => {
        setLoading(true);
        setError('');
        try {
            const res: any = await request.get('/api/relay/mobile-clients?days=7', { useLocalScope: true } as any);
            if (Array.isArray(res?.sources)) setSources(res.sources);
            else setError(res?.message || t('relay.unexpected_response'));
        } catch (e: any) {
            setError(e?.message || 'failed');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { void load(); }, []);

    const rows = (sources || []).flatMap((src) => (src.devices || []).flatMap((dev) =>
        (dev.clients || []).map((c) => ({ src, dev, c }))));
    const unreachable = (sources || []).filter((s) => !s.ok);

    return (
        <div className="rounded-lg border border-gray-100 dark:border-border px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-gray-900 dark:text-foreground">
                    {t('relay.activity_title', 'Relay Access (last 7 days)')}
                </div>
                <button
                    onClick={() => void load()}
                    disabled={loading}
                    className="text-xs text-gray-500 hover:text-gray-900 dark:text-muted-foreground dark:hover:text-foreground disabled:opacity-50 inline-flex items-center gap-1"
                >
                    {loading
                        ? <Loader2 className="w-3 h-3 animate-spin" />
                        : <RefreshCw className="w-3 h-3" />}
                    {t('relay.refresh', 'Refresh')}
                </button>
            </div>

            {error && !rows.length && (
                <div className="text-xs text-red-500">{t('relay.load_failed', { error, defaultValue: 'Load failed: {{error}}' })}</div>
            )}
            {!loading && !error && !rows.length && (
                <div className="text-xs text-gray-500 dark:text-muted-foreground">
                    {t('relay.no_clients', 'No client accessed this machine recently.')}
                </div>
            )}
            {unreachable.length > 0 && (
                <div className="text-xs text-amber-600 dark:text-amber-500">
                    {t('relay.activity_unavailable', {
                        labels: unreachable.map((s) => s.label).join(isZh ? '、' : ', '),
                        defaultValue: '{{labels}}: activity unavailable (enterprise server unreachable)',
                    })}
                </div>
            )}

            <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                {rows.slice(0, 200).map(({ src, dev, c }, idx) => (
                    <div key={`${src.sourceId}-${c.ip}-${c.userAgent}-${idx}`}
                        className="flex items-start gap-2 text-xs text-gray-600 dark:text-muted-foreground">
                        {/Capacitor|iPhone|iPad|Android/i.test(c.userAgent || '')
                            ? <Smartphone className="w-3.5 h-3.5 mt-[2px] shrink-0 text-emerald-500" />
                            : <Monitor className="w-3.5 h-3.5 mt-[2px] shrink-0 text-gray-400" />}
                        <div className="min-w-0 flex-1 leading-relaxed">
                            <div className="truncate">
                                {describeClient(c.userAgent || '', t)}
                                <span className="mx-1 opacity-40">·</span>
                                {t('relay.n_requests', { n: c.requests || 0, defaultValue: '{{n}} requests' })}
                                <span className="mx-1 opacity-40">·</span>
                                {timeAgo(c.lastAt || '', t)}
                            </div>
                            <div className="truncate opacity-70">
                                {c.ip || t('relay.unknown_ip')}
                                {c.lastPath && <>
                                    <span className="mx-1 opacity-40">·</span>
                                    {c.lastPath}
                                </>}
                                <span className="mx-1 opacity-40">·</span>
                                {src.label}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

/** Mobile relay settings dialog (docs 14.2 A#12). */
export default function MobileRelaySettings({ open, onOpenChange }: {
    open: boolean;
    onOpenChange: (next: boolean) => void;
}) {
    const { t, i18n } = useTranslation('base');
    const isZh = !!i18n.resolvedLanguage?.startsWith('zh');

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[520px] p-0 gap-0 overflow-hidden flex flex-col max-h-[85vh] dark:bg-card dark:border-border">
                <div className="relative shrink-0 flex items-center justify-center px-6 py-3 border-b border-gray-100 dark:border-border">
                    <DialogTitle className="text-base font-semibold text-gray-900 dark:text-foreground">
                        {t('relay.mobile_settings', 'Mobile Access')}
                    </DialogTitle>
                    <button
                        onClick={() => onOpenChange(false)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 ml-2 dark:text-muted-foreground dark:hover:text-foreground"
                    >
                        <X className="h-4 w-4" />
                        <span className="sr-only">Close</span>
                    </button>
                </div>
                <DialogDescription className="sr-only">
                    {t('relay.mobile_settings', 'Mobile Access')}
                </DialogDescription>
                <div className="px-6 py-4 space-y-3 flex-1 min-h-0 overflow-y-auto">
                    <RelayTunnelSettings isZh={isZh} />
                    <RelayActivitySettings isZh={isZh} />
                </div>
            </DialogContent>
        </Dialog>
    );
}
