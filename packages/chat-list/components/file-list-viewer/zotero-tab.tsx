/**
 * zotero-tab.tsx — Zotero 文献页签
 *
 * 视图：
 * - setup: 未配置时的连接引导（本地 / 远端 Zotero API）
 * - list:  文献列表（搜索、分页），点击条目弹出详情可预览/下载附件到项目目录
 *
 * 配置分层：
 * - 账号级连接配置（API Key 只配一次）
 * - 项目级关联（库 + 分类），可随时切换
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Library,
    Settings,
    Search,
    FileText,
    Download,
    Loader2,
    CheckCircle2,
    XCircle,
    RefreshCw,
    Link2,
    Check,
} from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { cn } from 'chat-list/lib/utils';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from 'chat-list/components/ui/dialog';
import useChatState from 'chat-list/hook/useChatState';
import { useAlert } from 'chat-list/components/ui/use-alert';
import {
    zoteroGetConfig,
    zoteroSaveConfig,
    zoteroSaveLink,
    zoteroPing,
    zoteroGroups,
    zoteroCollections,
    zoteroItems,
    zoteroItem,
    zoteroDownload,
    ZoteroProjectLink,
    ZoteroItem,
    ZoteroAttachment,
    ZoteroGroup,
    ZoteroCollection,
} from 'chat-list/service/zotero';

const PAGE_SIZE = 25;

interface IZoteroTabProps {
    onPreviewFile?: (path: string) => void;
    /** 已勾选的条目 key 集合，用于"添加到聊天" */
    selectedItems?: Set<string>;
    /** 勾选/取消勾选某个条目 */
    onToggleSelectItem?: (item: ZoteroItem) => void;
}

export default function ZoteroTab(props: IZoteroTabProps) {
    const { onPreviewFile, selectedItems, onToggleSelectItem } = props;
    const { currentProject } = useChatState();
    const { t } = useTranslation(['zotero', 'base']);
    const { showAlert } = useAlert();
    // useAlert 需要对象参数；统一在此包装
    const notify = useCallback((message: string, isError?: boolean) => {
        showAlert({
            title: isError ? t('error', 'Error') : t('success', 'Success'),
            description: message,
            confirmText: t('base:common.confirm', 'Confirm'),
            cancelText: t('base:common.cancel', 'Cancel'),
        });
    }, [showAlert, t]);
    const projectId = currentProject?.id ?? 0;

    // ─── 全局状态 ─────────────────────────────────────────────
    const [view, setView] = useState<'loading' | 'setup' | 'list'>('loading');
    const [hasAccount, setHasAccount] = useState(false);
    const [showSetup, setShowSetup] = useState(false);
    const [showLinkPanel, setShowLinkPanel] = useState(false);

    // 连接配置表单
    const [mode, setMode] = useState<'local' | 'remote'>('local');
    const [url, setUrl] = useState('http://localhost:23119/api');
    const [userId, setUserId] = useState('');
    const [apiKey, setApiKey] = useState('');
    const [savingConfig, setSavingConfig] = useState(false);
    const [pinging, setPinging] = useState(false);
    const [pingResult, setPingResult] = useState<{ ok: boolean; message: string } | null>(null);

    // 项目关联
    const [link, setLink] = useState<ZoteroProjectLink>({ library_scope: 'my', collection_key: null });
    const [groups, setGroups] = useState<ZoteroGroup[]>([]);
    const [collections, setCollections] = useState<ZoteroCollection[]>([]);
    const [loadingCollections, setLoadingCollections] = useState(false);

    // 文献列表
    const [items, setItems] = useState<ZoteroItem[]>([]);
    const [total, setTotal] = useState(0);
    const [query, setQuery] = useState('');
    const [loadingItems, setLoadingItems] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const searchTimerRef = useRef<number | null>(null);
    const itemsStartRef = useRef(0);

    // 附件操作 loading（key = `preview|download:${itemKey}`）
    const [busyKey, setBusyKey] = useState<string | null>(null);

    // ─── 初始化：加载配置 ─────────────────────────────────────
    const loadConfig = useCallback(async () => {
        try {
            const res = await zoteroGetConfig(projectId);
            if (res.account) {
                setHasAccount(true);
                setMode(res.account.mode);
                setUrl(res.account.url || 'http://localhost:23119/api');
                setUserId(res.account.user_id || '');
                setApiKey(res.account.api_key || '');
                if (res.link) {
                    setLink(res.link);
                }
                setView('list');
                setShowSetup(false);
            } else {
                setView('setup');
                setShowSetup(true);
            }
        } catch {
            setView('setup');
            setShowSetup(true);
        }
    }, [projectId]);

    useEffect(() => {
        loadConfig();
    }, [loadConfig]);

    // ─── 连接设置 ─────────────────────────────────────────────
    const handleSaveConfig = useCallback(async () => {
        setSavingConfig(true);
        try {
            await zoteroSaveConfig({ mode, url, user_id: userId, api_key: apiKey });
            setHasAccount(true);
            setShowSetup(false);
            setView('list');
            notify(t('config_saved', 'Settings saved'));
        } catch (e: any) {
            notify(e?.message || t('save_failed', 'Failed to save settings'), true);
        } finally {
            setSavingConfig(false);
        }
    }, [mode, url, userId, apiKey, showAlert, t]);

    const handlePing = useCallback(async () => {
        setPinging(true);
        setPingResult(null);
        try {
            await zoteroSaveConfig({ mode, url, user_id: userId, api_key: apiKey });
            const res = await zoteroPing();
            setPingResult({
                ok: true,
                message: res?.totalResults !== undefined
                    ? `${t('connection_ok', 'Connection successful')} (${res.totalResults} ${t('items_unit', 'items')})`
                    : t('connection_ok', 'Connection successful'),
            });
        } catch (e: any) {
            setPingResult({
                ok: false,
                message: e?.response?.data?.message || e?.message || t('connection_failed', 'Connection failed. Make sure Zotero 7+ is running (local) or credentials are correct (remote).'),
            });
        } finally {
            setPinging(false);
        }
    }, [mode, url, userId, apiKey, t]);

    // ─── 项目关联（库 / 分类）──────────────────────────────────
    const loadCollections = useCallback(async (scope: string) => {
        setLoadingCollections(true);
        try {
            const cols = await zoteroCollections(scope);
            setCollections(cols);
        } catch {
            setCollections([]);
        } finally {
            setLoadingCollections(false);
        }
    }, []);

    const handleOpenLinkPanel = useCallback(async () => {
        setShowLinkPanel(true);
        if (mode === 'remote') {
            try {
                const gs = await zoteroGroups();
                setGroups(gs);
            } catch {
                setGroups([]);
            }
        }
        loadCollections(link.library_scope);
    }, [mode, link.library_scope, loadCollections]);

    const handleScopeChange = useCallback((scope: string) => {
        setLink((prev) => ({ ...prev, library_scope: scope, collection_key: null, collection_name: null }));
        loadCollections(scope);
    }, [loadCollections]);

    // ─── 文献列表 ─────────────────────────────────────────────
    const loadItems = useCallback(async (reset: boolean, q: string) => {
        if (reset) {
            itemsStartRef.current = 0;
            setLoadingItems(true);
        } else {
            setLoadingMore(true);
        }
        try {
            const start = reset ? 0 : itemsStartRef.current;
            const res = await zoteroItems(projectId, { q, start, limit: PAGE_SIZE });
            itemsStartRef.current = start + res.items.length;
            setTotal(res.total);
            setItems((prev) => (reset ? res.items : [...prev, ...res.items]));
        } catch (e: any) {
            if (reset) setItems([]);
            notify(e?.response?.data?.message || e?.message || t('load_failed', 'Failed to load items'), true);
        } finally {
            setLoadingItems(false);
            setLoadingMore(false);
        }
    }, [projectId, showAlert, t]);

    // 供保存关联后刷新列表使用
    const loadItemsRef = useRef<(reset: boolean, q: string) => void>(() => { });
    useEffect(() => {
        loadItemsRef.current = (reset, q) => { loadItems(reset, q); };
    }, [loadItems]);

    const handleSaveLink = useCallback(async () => {
        try {
            await zoteroSaveLink(projectId, link);
            setShowLinkPanel(false);
            notify(t('link_saved', 'Library link saved'));
            loadItemsRef.current(true, query);
        } catch (e: any) {
            notify(e?.message || t('save_failed', 'Failed to save'), true);
        }
    }, [projectId, link, query, showAlert, t]);

    useEffect(() => {
        if (view === 'list' && hasAccount) {
            loadItems(true, '');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, hasAccount]);

    const handleSearchChange = useCallback((value: string) => {
        setQuery(value);
        if (searchTimerRef.current !== null) {
            window.clearTimeout(searchTimerRef.current);
        }
        searchTimerRef.current = window.setTimeout(() => {
            loadItems(true, value);
        }, 400);
    }, [loadItems]);

    const handleLoadMore = useCallback(() => {
        if (items.length < total) {
            loadItems(false, query);
        }
    }, [items.length, total, query, loadItems]);

    // ─── 详情 / 附件操作 ──────────────────────────────────────
    /** 取条目的最佳可预览附件（优先 PDF / imported_file） */
    const getBestAttachment = useCallback(async (item: ZoteroItem): Promise<ZoteroAttachment | null> => {
        const res = await zoteroItem(projectId, item.key);
        const attachments = res.attachments || [];
        if (attachments.length === 0) return null;
        return (
            attachments.find((a) => a.linkMode === 'imported_file' && (a.contentType || '').includes('pdf')) ||
            attachments.find((a) => (a.contentType || '').includes('pdf')) ||
            attachments.find((a) => a.linkMode === 'imported_file') ||
            attachments[0]
        );
    }, [projectId]);

    /** 点击条目：自动下载最佳附件并预览 */
    const handleItemPreview = useCallback(async (item: ZoteroItem) => {
        if (busyKey) return;
        setBusyKey(`preview:${item.key}`);
        try {
            const att = await getBestAttachment(item);
            if (!att) {
                notify(t('no_attachments', 'No attachments'), true);
                return;
            }
            const res = await zoteroDownload(projectId, item.key, att);
            onPreviewFile?.(res.relativePath);
        } catch (e: any) {
            notify(e?.response?.data?.message || e?.message || t('download_failed', 'Download failed'), true);
        } finally {
            setBusyKey(null);
        }
    }, [busyKey, getBestAttachment, projectId, onPreviewFile, notify, t]);

    /** 点击下载按钮：保存附件到项目目录并提示路径 */
    const handleItemDownload = useCallback(async (item: ZoteroItem) => {
        if (busyKey) return;
        setBusyKey(`download:${item.key}`);
        try {
            const att = await getBestAttachment(item);
            if (!att) {
                notify(t('no_attachments', 'No attachments'), true);
                return;
            }
            const res = await zoteroDownload(projectId, item.key, att);
            notify(t('downloaded_to', { path: res.relativePath, defaultValue: `Saved to ${res.relativePath}` }));
        } catch (e: any) {
            notify(e?.response?.data?.message || e?.message || t('download_failed', 'Download failed'), true);
        } finally {
            setBusyKey(null);
        }
    }, [busyKey, getBestAttachment, projectId, notify, t]);

    // ─── 渲染：加载中 ─────────────────────────────────────────
    if (view === 'loading') {
        return (
            <div className="flex flex-col items-center justify-center flex-1 text-gray-400">
                <Loader2 className="h-5 w-5 animate-spin mb-2" />
                <span className="text-xs">{t('loading', 'Loading...')}</span>
            </div>
        );
    }

    // ─── 渲染：未配置引导 ─────────────────────────────────────
    if (view === 'setup' || showSetup) {
        return (
            <div className="flex flex-col flex-1 overflow-hidden">
                <div className="flex flex-col items-center justify-center flex-1 px-6 py-8">
                    <div className="h-14 w-14 rounded-full bg-gray-100 dark:bg-card flex items-center justify-center mb-3">
                        <Library className="h-7 w-7 text-gray-400 dark:text-muted-foreground" />
                    </div>
                    <h3 className="text-base font-semibold text-gray-700 dark:text-foreground mb-1">
                        {t('setup_title', 'Connect Zotero')}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-muted-foreground max-w-[320px] mb-4 text-center">
                        {t('setup_desc', 'Connect to a local or remote Zotero library to browse references and download attachments into this project.')}
                    </p>
                    <Button variant="default" size="sm" className="h-8" onClick={() => setShowSetup(true)}>
                        <Settings className="h-4 w-4" />
                        {t('setup_open', 'Open Settings')}
                    </Button>
                </div>
                {renderSetupDialog()}
            </div>
        );
    }

    // ─── 渲染：设置弹窗（setup 与 list 共用）───────────────────
    function renderSetupDialog() {
        return (
            <Dialog open={showSetup} onOpenChange={setShowSetup}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{t('setup_title', 'Connect Zotero')}</DialogTitle>
                        <DialogDescription>
                            {t('setup_dialog_desc', 'API keys are account-level: configure once, reuse across projects. Local mode needs no API key.')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div className="flex gap-2">
                            <Button
                                variant={mode === 'local' ? 'default' : 'outline'}
                                size="sm"
                                className="flex-1"
                                onClick={() => setMode('local')}
                            >
                                {t('mode_local', 'Local (Zotero 7+)')}
                            </Button>
                            <Button
                                variant={mode === 'remote' ? 'default' : 'outline'}
                                size="sm"
                                className="flex-1"
                                onClick={() => setMode('remote')}
                            >
                                {t('mode_remote', 'Remote (api.zotero.org)')}
                            </Button>
                        </div>
                        {mode === 'local' && (
                            <div>
                                <label className="text-xs text-gray-500 dark:text-muted-foreground block mb-1">
                                    {t('url_label', 'Local API URL')}
                                </label>
                                <Input
                                    value={url}
                                    onChange={(e) => setUrl(e.target.value)}
                                    placeholder="http://localhost:23119/api"
                                    className="h-8 text-xs"
                                />
                                <p className="text-[11px] text-gray-400 mt-1">
                                    {t('url_hint', 'Requires Zotero 7+ running with "Allow other applications on this computer to communicate with Zotero" enabled.')}
                                </p>
                            </div>
                        )}
                        {mode === 'remote' && (
                            <>
                                <div>
                                    <label className="text-xs text-gray-500 dark:text-muted-foreground block mb-1">
                                        {t('user_id', 'Zotero User ID')}
                                    </label>
                                    <Input value={userId} onChange={(e) => setUserId(e.target.value)} className="h-8 text-xs" />
                                </div>
                                <div>
                                    <label className="text-xs text-gray-500 dark:text-muted-foreground block mb-1">
                                        {t('api_key', 'API Key')}
                                    </label>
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
                                        : 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 break-all'
                                )}
                            >
                                {pingResult.ok
                                    ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                    : <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                                <span>{pingResult.message}</span>
                            </div>
                        )}
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" size="sm" className="h-8" onClick={handlePing} disabled={pinging}>
                            {pinging ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            {t('test_connection', 'Test Connection')}
                        </Button>
                        <Button variant="default" size="sm" className="h-8" onClick={handleSaveConfig} disabled={savingConfig}>
                            {savingConfig ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                            {t('save', 'Save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }

    // ─── 渲染：文献列表 ───────────────────────────────────────
    const collectionLabel = link.collection_key
        ? (link.collection_name || link.collection_key)
        : t('all_collections', 'All Collections');

    return (
        <div className="flex flex-col flex-1 overflow-hidden">
            {/* 顶部工具栏 */}
            <div className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 border-b dark:border-border">
                <div className="relative flex-1">
                    <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" />
                    <Input
                        value={query}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder={t('search_placeholder', 'Search references...')}
                        className="h-7 text-xs pl-7"
                    />
                </div>
                <Button variant="ghost" size="sm" className="gap-1 h-7 px-2 text-xs" onClick={handleOpenLinkPanel} title={t('library_link', 'Library Link')}>
                    <Link2 className="h-3.5 w-3.5" />
                    <span className="max-w-[120px] truncate">{collectionLabel}</span>
                </Button>
                <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setShowSetup(true)} title={t('settings', 'Settings')}>
                    <Settings className="h-3.5 w-3.5" />
                </Button>
            </div>

            {/* 列表 */}
            <div className="flex-1 overflow-y-auto">
                {loadingItems ? (
                    <div className="flex items-center justify-center py-10 text-gray-400">
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        <span className="text-xs">{t('loading', 'Loading...')}</span>
                    </div>
                ) : items.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-gray-400">
                        <Library className="h-8 w-8 mb-2" />
                        <span className="text-xs">{t('items_empty', 'No references found')}</span>
                    </div>
                ) : (
                    items.map((item) => {
                        const busyPreview = busyKey === `preview:${item.key}`;
                        const busyDownload = busyKey === `download:${item.key}`;
                        return (
                            <div
                                key={item.key}
                                onClick={() => handleItemPreview(item)}
                                className="w-full text-left px-3 py-2 border-b dark:border-border hover:bg-gray-50 dark:hover:bg-card flex items-start gap-2 cursor-pointer"
                            >
                                {/* checkbox: add item to chat context */}
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleSelectItem?.(item);
                                    }}
                                    className={cn(
                                        "h-3 w-3 rounded border flex items-center justify-center flex-shrink-0 mt-1 transition-colors cursor-pointer",
                                        selectedItems?.has(item.key)
                                            ? "bg-primary border-primary"
                                            : "border-gray-300 dark:border-border bg-white dark:bg-card"
                                    )}
                                    title={t('select_item', 'Select for chat')}
                                >
                                    {selectedItems?.has(item.key) && (
                                        <Check className="h-2 w-2 text-white stroke-[3]" />
                                    )}
                                </button>
                                {busyPreview ? (
                                    <Loader2 className="h-4 w-4 text-gray-400 shrink-0 mt-0.5 animate-spin" />
                                ) : (
                                    <FileText className="h-4 w-4 text-gray-400 shrink-0 mt-0.5" />
                                )}
                                <div className="flex-1 min-w-0">
                                    <div className="text-xs font-medium text-gray-800 dark:text-foreground truncate">{item.title}</div>
                                    <div className="text-[11px] text-gray-400 truncate">
                                        {item.creators.slice(0, 3).join(', ')}
                                        {item.creators.length > 3 ? ' et al.' : ''}
                                        {item.date ? ` · ${item.date.slice(0, 4)}` : ''}
                                    </div>
                                </div>
                                {item.numChildren > 0 && (
                                    <span className="text-[10px] text-gray-400 shrink-0 mt-1">{item.numChildren}📎</span>
                                )}
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleItemDownload(item);
                                    }}
                                    className="p-1 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                                    title={t('download', 'Download')}
                                >
                                    {busyDownload ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Download className="h-3.5 w-3.5" />
                                    )}
                                </button>
                            </div>
                        );
                    })
                )}
                {!loadingItems && items.length < total && (
                    <div className="flex justify-center py-2">
                        <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={handleLoadMore} disabled={loadingMore}>
                            {loadingMore ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                            {t('load_more', 'Load more')} ({items.length}/{total})
                        </Button>
                    </div>
                )}
            </div>

            {renderSetupDialog()}
            {renderLinkPanelDialog()}
        </div>
    );

    // ─── 渲染：库 / 分类关联弹窗 ───────────────────────────────
    function renderLinkPanelDialog() {
        return (
            <Dialog open={showLinkPanel} onOpenChange={setShowLinkPanel}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>{t('library_link', 'Library Link')}</DialogTitle>
                        <DialogDescription>
                            {t('library_link_desc', 'Choose which Zotero library and collection this project is linked to.')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div>
                            <label className="text-xs text-gray-500 dark:text-muted-foreground block mb-1">
                                {t('library', 'Library')}
                            </label>
                            <select
                                value={link.library_scope}
                                onChange={(e) => handleScopeChange(e.target.value)}
                                className="w-full h-8 text-xs rounded border border-gray-200 dark:border-border bg-transparent px-2"
                            >
                                <option value="my">{t('my_library', 'My Library')}</option>
                                {groups.map((g) => (
                                    <option key={g.id} value={`group:${g.id}`}>{g.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs text-gray-500 dark:text-muted-foreground block mb-1">
                                {t('collection', 'Collection')}
                            </label>
                            {loadingCollections ? (
                                <div className="flex items-center gap-2 text-xs text-gray-400 py-1">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    {t('loading', 'Loading...')}
                                </div>
                            ) : (
                                <select
                                    value={link.collection_key || ''}
                                    onChange={(e) => {
                                        const key = e.target.value;
                                        const col = collections.find((c) => c.key === key);
                                        setLink((prev) => ({
                                            ...prev,
                                            collection_key: key || null,
                                            collection_name: col?.name || null,
                                        }));
                                    }}
                                    className="w-full h-8 text-xs rounded border border-gray-200 dark:border-border bg-transparent px-2"
                                >
                                    <option value="">{t('all_collections', 'All Collections')}</option>
                                    {collections.map((c) => (
                                        <option key={c.key} value={c.key}>{c.name}</option>
                                    ))}
                                </select>
                            )}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="default" size="sm" className="h-8" onClick={handleSaveLink}>
                            <CheckCircle2 className="h-4 w-4" />
                            {t('save', 'Save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        );
    }
}

