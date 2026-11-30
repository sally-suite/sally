import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Smartphone, Monitor, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import request from 'chat-list/utils/request';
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
    /** 本机另一个桌面端实例正持有中继隧道 */
    paused?: boolean;
    holder?: { pid: number; since: number } | null;
}

/**
 * 「允许移动端控制」（docs 第 6.2 节安全开关）：开启后桌面端主动出站 WSS 连接
 * 企业服 /relay 注册本机为受控设备，手机端/企业端 Web 即可经中继访问本机。
 * 默认关闭，关闭时隧道全部断开，不影响现有单机使用。
 */
function RelayTunnelSettings({ isZh }: { isZh: boolean }) {
    const [status, setStatus] = useState<RelayStatus | null>(null);
    const [saving, setSaving] = useState(false);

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

    const online = (status?.tunnels || []).filter((t) => t.status === 'online').length;
    const connectedEnterprise = (status?.tunnels || []).length > 0;

    return (
        <div className="rounded-lg border border-gray-100 dark:border-border px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-gray-900 dark:text-foreground">
                    {isZh ? '允许移动端控制' : 'Allow Mobile Control'}
                </div>
                <Switch
                    checked={!!status?.enabled}
                    disabled={saving || !status}
                    onCheckedChange={(checked) => void toggleEnabled(checked)}
                />
            </div>
            <div className="text-xs text-gray-500 dark:text-muted-foreground leading-relaxed">
                {isZh
                    ? '开启后本机将主动连接企业服务器并注册为受控设备，同一企业账号的手机端与企业端网页可远程访问本机项目。默认关闭。'
                    : 'When enabled, this machine connects outbound to the enterprise server as a controlled device; mobile and enterprise web clients under the same account can access its projects remotely. Off by default.'}
            </div>
            {status?.enabled && (
                <div className="text-xs text-gray-500 dark:text-muted-foreground">
                    {status.paused
                        ? (isZh
                            ? `中继隧道由本机另一个桌面端实例（进程 ${status.holder?.pid ?? '-'}）持有，本窗口暂不连接。请退出旧的桌面端实例后重试。`
                            : `Relay tunnels are held by another desktop instance on this machine (pid ${status.holder?.pid ?? '-'}); this window will not connect. Quit the older instance and retry.`)
                        : connectedEnterprise
                            ? (isZh
                                ? `已连接企业服务器，${online}/${status.tunnels.length} 条通道在线（设备名：${status.deviceName}）`
                                : `Connected, ${online}/${status.tunnels.length} tunnel(s) online (device: ${status.deviceName})`)
                            : (isZh ? '尚未连接企业服务器：请先在上方连接企业服务器。' : 'No enterprise server connected yet.')}
                </div>
            )}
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

/** UA → 一句人话，够用户认出「这是哪台设备在用我的电脑」 */
function describeClient(userAgent: string, isZh: boolean): string {
    const ua = userAgent || '';
    if (!ua) return isZh ? '未知客户端' : 'Unknown client';
    const os = /iPhone|iPad|iPod|CPU.*OS/i.test(ua)
        ? (isZh ? 'iOS' : 'iOS')
        : /Android/i.test(ua) ? (isZh ? '安卓' : 'Android') : '';
    const shell = /Capacitor/i.test(ua)
        ? (isZh ? '手机 App' : 'mobile app')
        : /Electron/i.test(ua)
            ? (isZh ? '桌面 App' : 'desktop app')
            : /;( *wv *)|Mobile Safari/i.test(ua) && os
                ? (isZh ? '手机浏览器' : 'mobile browser')
                : '';
    if (os || shell) {
        const parts = [os, shell].filter(Boolean);
        if (isZh) return `${parts.join(' ')}${ua.includes('iPad') ? '（iPad）' : ''}`;
        return parts.join(' ');
    }
    if (/^(curl|Wget|Go-http-client|node|okhttp|Python-urllib)/i.test(ua.trim())) {
        return isZh ? `命令行/脚本（${ua.trim().split(/[\s/]/)[0]}）` : `CLI/script (${ua.trim().split(/[\s/]/)[0]})`;
    }
    const browser = /Edg\//i.test(ua) ? 'Edge'
        : /OPR\//i.test(ua) ? 'Opera'
            : /Chrome\//i.test(ua) ? 'Chrome'
                : /Firefox\//i.test(ua) ? 'Firefox'
                    : /Safari\//i.test(ua) ? 'Safari' : '';
    if (browser) return isZh ? `${browser} 浏览器` : `${browser} browser`;
    return ua.slice(0, 40);
}

function timeAgo(iso: string, isZh: boolean): string {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return '';
    const min = Math.floor((Date.now() - t) / 60_000);
    if (min < 1) return isZh ? '刚刚' : 'just now';
    if (min < 60) return isZh ? `${min} 分钟前` : `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return isZh ? `${hr} 小时前` : `${hr}h ago`;
    const day = Math.floor(hr / 24);
    if (day < 30) return isZh ? `${day} 天前` : `${day}d ago`;
    return new Date(t).toLocaleDateString();
}

/**
 * 「最近通过中继访问本机的客户端」（docs 6.2 时序图最后一步 / 14.2 A#2）
 *
 * 手机端不是 `relay_devices` 里的受控设备（只有桌面端出站 `/relay/connect` 会建档），它只是
 * 同账号的 JWT 调用方，与本机天然配对、没有独立的授权关系可撤。因此桌面端这一侧能落地的
 * 「可见/可管」是两件事：这里给出**谁在什么时间访问了本机的什么路径**，而「管」由上方
 * 「允许移动端控制」开关承担——关掉即刻断开全部隧道，等价于吊销所有移动会话。
 */
function RelayActivitySettings({ isZh }: { isZh: boolean }) {
    const [sources, setSources] = useState<RelayActivitySource[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const load = async () => {
        setLoading(true);
        setError('');
        try {
            // request 层（request.desk.ts）在 code===0 时已经返回 data 本身，
            // 这里拿到的是 { deviceId, days, sources }，不可再判 res.code。
            const res: any = await request.get('/api/relay/mobile-clients?days=7', { useLocalScope: true } as any);
            if (Array.isArray(res?.sources)) setSources(res.sources);
            else setError(res?.message || (isZh ? '返回数据格式不正确' : 'unexpected response'));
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
                    {isZh ? '中继访问记录（近 7 天）' : 'Relay Access (last 7 days)'}
                </div>
                <button
                    onClick={() => void load()}
                    disabled={loading}
                    className="text-xs text-gray-500 hover:text-gray-900 dark:text-muted-foreground dark:hover:text-foreground disabled:opacity-50 inline-flex items-center gap-1"
                >
                    {loading
                        ? <Loader2 className="w-3 h-3 animate-spin" />
                        : <RefreshCw className="w-3 h-3" />}
                    {isZh ? '刷新' : 'Refresh'}
                </button>
            </div>

            {error && !rows.length && (
                <div className="text-xs text-red-500">{isZh ? `读取失败：${error}` : `Load failed: ${error}`}</div>
            )}
            {!loading && !error && !rows.length && (
                <div className="text-xs text-gray-500 dark:text-muted-foreground">
                    {isZh ? '近期没有客户端通过中继访问本机。' : 'No client accessed this machine recently.'}
                </div>
            )}
            {unreachable.length > 0 && (
                <div className="text-xs text-amber-600 dark:text-amber-500">
                    {unreachable.map((s) => s.label).join('、')}
                    {isZh ? '：无法读取访问记录（企业服务器不可达）' : ': activity unavailable (enterprise server unreachable)'}
                </div>
            )}

            {/* 记录条数不可预知：固定高度自带滚动，保证上方权限开关始终可见 */}
            <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                {rows.slice(0, 200).map(({ src, dev, c }, idx) => (
                    <div key={`${src.sourceId}-${c.ip}-${c.userAgent}-${idx}`}
                        className="flex items-start gap-2 text-xs text-gray-600 dark:text-muted-foreground">
                        {/Capacitor|iPhone|iPad|Android/i.test(c.userAgent || '')
                            ? <Smartphone className="w-3.5 h-3.5 mt-[2px] shrink-0 text-emerald-500" />
                            : <Monitor className="w-3.5 h-3.5 mt-[2px] shrink-0 text-gray-400" />}
                        <div className="min-w-0 flex-1 leading-relaxed">
                            <div className="truncate">
                                {describeClient(c.userAgent || '', isZh)}
                                <span className="mx-1 opacity-40">·</span>
                                {isZh ? `${c.requests || 0} 次请求` : `${c.requests || 0} requests`}
                                <span className="mx-1 opacity-40">·</span>
                                {timeAgo(c.lastAt || '', isZh)}
                            </div>
                            <div className="truncate opacity-70">
                                {c.ip || (isZh ? '未知 IP' : 'no ip')}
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

/**
 * 移动端（中继）设置：左侧菜单入口打开的独立弹窗（docs 14.2 A#12）
 *
 * 原先这两块内嵌在「连接管理」弹窗的企业 tab 里，记录一长就把上方表单顶出可视区；
 * 拆成独立入口后，弹窗只承载中继权限 + 访问记录，正文自带滚动。
 */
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
