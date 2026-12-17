/** EndNote tab: local .enl library browse (desk). */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    BookMarked,
    Settings,
    Search,
    FileText,
    Loader2,
    FolderOpen,
    Check,
} from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { cn } from 'chat-list/lib/utils';
import { workspaceSplitColumnHeaderClass } from 'chat-list/components/workspace-split-column-header';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useAlert } from 'chat-list/components/ui/use-alert';
import {
    endnoteDownload,
    endnoteGetConfig,
    endnoteItems,
    endnoteItem,
    endnoteSaveLink,
    type EndNoteItem,
} from 'chat-list/service/endnote';

const PAGE_SIZE = 25;

interface IEndNoteTabProps {
    onPreviewFile?: (path: string, meta?: { recordId?: string; title?: string }) => void;
    selectedItems?: Set<string>;
    onToggleSelectItem?: (item: EndNoteItem) => void;
}

async function pickEnlFile(): Promise<string | null> {
    const api = (window as { electronAPI?: { selectFile?: (opts: unknown) => Promise<string | null> } }).electronAPI;
    if (!api?.selectFile) return null;
    return api.selectFile({
        filters: [{ name: 'EndNote Library', extensions: ['enl'] }],
    });
}

export default function EndNoteTab(props: IEndNoteTabProps) {
    const { onPreviewFile, selectedItems, onToggleSelectItem } = props;
    const currentProject = useProjectStore((s) => s.currentProject);
    const { t } = useTranslation(['base']);
    const { showAlert } = useAlert();
    const projectId = currentProject?.id ?? 0;

    const [view, setView] = useState<'loading' | 'setup' | 'list'>('loading');
    const [libraryPath, setLibraryPath] = useState('');
    const [showSetup, setShowSetup] = useState(false);
    const [savingPath, setSavingPath] = useState(false);

    const [items, setItems] = useState<EndNoteItem[]>([]);
    const [total, setTotal] = useState(0);
    const [query, setQuery] = useState('');
    const [loadingItems, setLoadingItems] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const itemsStartRef = useRef(0);
    const searchTimerRef = useRef<number | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);

    const notify = useCallback((message: string, isError?: boolean) => {
        showAlert({
            title: isError ? t('common.error', 'Error') : t('common.success', 'Success'),
            description: message,
            confirmText: t('common.confirm', 'Confirm'),
        });
    }, [showAlert, t]);

    const loadConfig = useCallback(async () => {
        setView('loading');
        try {
            const res = await endnoteGetConfig(projectId);
            if (res.link?.library_path) {
                setLibraryPath(res.link.library_path);
                setView('list');
            } else {
                setView('setup');
            }
        } catch {
            setView('setup');
        }
    }, [projectId]);

    useEffect(() => {
        void loadConfig();
    }, [loadConfig]);

    const loadItems = useCallback(async (reset: boolean, q: string) => {
        if (reset) {
            setLoadingItems(true);
            itemsStartRef.current = 0;
        } else {
            setLoadingMore(true);
        }
        try {
            const start = reset ? 0 : itemsStartRef.current;
            const res = await endnoteItems(projectId, { q, start, limit: PAGE_SIZE });
            itemsStartRef.current = start + res.items.length;
            setTotal(res.total);
            setItems((prev) => (reset ? res.items : [...prev, ...res.items]));
        } catch (e: unknown) {
            const err = e as { response?: { data?: { message?: string } }; message?: string };
            if (reset) setItems([]);
            notify(err?.response?.data?.message || err?.message || t('desk.endnote_load_failed', 'Failed to load references'), true);
        } finally {
            setLoadingItems(false);
            setLoadingMore(false);
        }
    }, [projectId, notify, t]);

    useEffect(() => {
        if (view === 'list') {
            void loadItems(true, '');
        }
    }, [view, loadItems]);

    const handleSearchChange = useCallback((value: string) => {
        setQuery(value);
        if (searchTimerRef.current !== null) {
            window.clearTimeout(searchTimerRef.current);
        }
        searchTimerRef.current = window.setTimeout(() => {
            void loadItems(true, value);
        }, 400);
    }, [loadItems]);

    const handleLoadMore = useCallback(() => {
        if (items.length < total) {
            void loadItems(false, query);
        }
    }, [items.length, total, query, loadItems]);

    const handleSaveLibrary = useCallback(async () => {
        const pathValue = libraryPath.trim();
        if (!pathValue) return;
        setSavingPath(true);
        try {
            await endnoteSaveLink(projectId, pathValue);
            setShowSetup(false);
            setView('list');
            notify(t('desk.endnote_library_linked', 'Library linked'));
        } catch (e: unknown) {
            const err = e as { response?: { data?: { message?: string } }; message?: string };
            notify(err?.response?.data?.message || err?.message || t('desk.endnote_connection_failed', 'Could not open library'), true);
        } finally {
            setSavingPath(false);
        }
    }, [libraryPath, projectId, notify, t]);

    const handleItemPreview = useCallback(async (item: EndNoteItem) => {
        if (busyKey) return;
        setBusyKey(`preview:${item.id}`);
        try {
            const detail = await endnoteItem(projectId, item.id);
            if (!detail.attachments?.length) {
                notify(t('desk.endnote_no_pdf', 'No PDF attachment in library'), true);
                return;
            }
            const dl = await endnoteDownload(projectId, item.id, detail.attachments[0].title);
            onPreviewFile?.(dl.relativePath, { recordId: item.id, title: item.title });
        } catch (e: unknown) {
            const err = e as { response?: { data?: { message?: string } }; message?: string };
            notify(err?.response?.data?.message || err?.message || t('desk.endnote_download_failed', 'Copy failed'), true);
        } finally {
            setBusyKey(null);
        }
    }, [busyKey, projectId, onPreviewFile, notify, t]);

    if (view === 'loading') {
        return (
            <div className="flex flex-col items-center justify-center flex-1 text-gray-400">
                <Loader2 className="h-5 w-5 animate-spin mb-2" />
                <span className="text-xs">{t('common.loading', 'Loading...')}</span>
            </div>
        );
    }

    if (view === 'setup' || showSetup) {
        return (
            <div className="flex flex-col flex-1 overflow-hidden px-4 py-6">
                <div className="flex flex-col items-center text-center mb-4">
                    <div className="h-14 w-14 rounded-full bg-gray-100 dark:bg-card flex items-center justify-center mb-3">
                        <BookMarked className="h-7 w-7 text-gray-400 dark:text-muted-foreground" />
                    </div>
                    <h3 className="text-base font-semibold text-gray-700 dark:text-foreground mb-1">
                        {t('desk.endnote_setup_title', 'Link EndNote library')}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-muted-foreground max-w-[320px]">
                        {t('desk.endnote_setup_desc', 'Choose a local EndNote .enl file. Sally reads the catalog read-only; PDFs are copied into the project when you preview or add references.')}
                    </p>
                </div>
                <div className="space-y-2 max-w-md mx-auto w-full">
                    <label className="text-xs text-muted-foreground">{t('desk.endnote_library_path', 'Library file (.enl)')}</label>
                    <div className="flex gap-2">
                        <Input
                            value={libraryPath}
                            onChange={(e) => setLibraryPath(e.target.value)}
                            className="h-8 text-xs flex-1"
                            placeholder="/path/to/MyLibrary.enl"
                        />
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={async () => {
                                const picked = await pickEnlFile();
                                if (picked) setLibraryPath(picked);
                            }}
                        >
                            <FolderOpen className="h-4 w-4" />
                        </Button>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        className="h-8 w-full"
                        disabled={savingPath || !libraryPath.trim()}
                        onClick={() => void handleSaveLibrary()}
                    >
                        {savingPath && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                        {t('desk.endnote_save_library', 'Save')}
                    </Button>
                    {view === 'list' && (
                        <Button type="button" variant="ghost" size="sm" className="h-8 w-full" onClick={() => setShowSetup(false)}>
                            {t('common.cancel', 'Cancel')}
                        </Button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className={cn(workspaceSplitColumnHeaderClass, 'gap-2 px-3')}>
                <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <Input
                    value={query}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder={t('desk.endnote_search_placeholder', 'Search references…')}
                    className="h-7 border-0 shadow-none focus-visible:ring-0 text-xs px-0"
                />
                <button
                    type="button"
                    className="shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-accent"
                    title={t('desk.endnote_library_settings', 'Library settings')}
                    onClick={() => setShowSetup(true)}
                >
                    <Settings className="h-3.5 w-3.5" />
                </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
                {loadingItems && items.length === 0 ? (
                    <div className="flex justify-center py-8">
                        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                ) : items.length === 0 ? (
                    <p className="text-xs text-center text-muted-foreground py-8 px-4">
                        {t('desk.endnote_empty', 'No references found')}
                    </p>
                ) : (
                    <ul className="divide-y dark:divide-border">
                        {items.map((item) => {
                            const selected = selectedItems?.has(item.id);
                            const busy = busyKey === `preview:${item.id}`;
                            return (
                                <li key={item.id} className="px-3 py-2 hover:bg-gray-50 dark:hover:bg-accent/40">
                                    <div className="flex items-start gap-2">
                                        {onToggleSelectItem && (
                                            <button
                                                type="button"
                                                onClick={() => onToggleSelectItem(item)}
                                                className={cn(
                                                    'mt-0.5 h-4 w-4 shrink-0 rounded border flex items-center justify-center',
                                                    selected
                                                        ? 'bg-primary border-primary text-primary-foreground'
                                                        : 'border-gray-300 dark:border-border',
                                                )}
                                            >
                                                {selected && <Check className="h-3 w-3" />}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className="flex-1 min-w-0 text-left"
                                            onClick={() => void handleItemPreview(item)}
                                            disabled={busy}
                                        >
                                            <div className="text-sm font-medium text-gray-800 dark:text-foreground line-clamp-2">
                                                {item.title}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                                                {[item.creators.slice(0, 2).join(', '), item.year].filter(Boolean).join(' · ')}
                                                {item.hasPdf && (
                                                    <span className="ml-1 inline-flex items-center gap-0.5">
                                                        <FileText className="h-3 w-3 inline opacity-60" />
                                                        PDF
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                        {busy && <Loader2 className="h-4 w-4 animate-spin shrink-0 mt-1" />}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {items.length > 0 && items.length < total && (
                    <div className="p-3">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full h-8"
                            disabled={loadingMore}
                            onClick={() => handleLoadMore()}
                        >
                            {loadingMore && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                            {t('desk.endnote_load_more', 'Load more')}
                        </Button>
                    </div>
                )}
            </div>
        </div>
    );
}