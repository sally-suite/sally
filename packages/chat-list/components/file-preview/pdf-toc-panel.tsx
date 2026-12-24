import React, { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { cn } from 'chat-list/lib/utils';
import { Download, ListTree, LayoutGrid, MessageSquare, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    commentHighlightColor,
    PDF_HIGHLIGHT_DOT,
    type PdfComment,
} from 'chat-list/workspace-preview/pdf-comments';

/** PDF outline item (page is 1-based; null when unresolvable — title only). */
export interface PdfTocItem {
    title: string;
    page: number | null;
    items?: PdfTocItem[];
}

interface PdfTocPanelProps {
    /** Base z-index shared with the highlight layer (button/panel add offsets). */
    overlayZIndex?: number;
    gotoPage: (page: number) => void;
    /** Live page count (queried when the panel opens; counts lazily rendered pages). */
    getPageCount: () => number;
    /** Sync thumbnail from a rendered canvas; null if unavailable. */
    getPageThumbnail?: (page: number) => string | null;
    /** Async thumbnail fallback: offscreen pdfjs render for lazy pages. */
    renderPageThumbnail?: (page: number) => Promise<string | null>;
    /** Outline provider; null/empty means no outline and hides the tab. */
    getOutline?: () => Promise<PdfTocItem[] | null> | PdfTocItem[] | null;
    /** Current document's comments (page-sorted); passing enables the comments tab. */
    comments?: PdfComment[];
    onJumpComment?: (comment: PdfComment) => void;
    /** Export comments to Markdown; passing shows the export button. */
    onExportComments?: () => void;
    exportingComments?: boolean;
}

type TocTab = 'pages' | 'outline' | 'comments';

function OutlineTree({
    items,
    depth,
    onJump,
}: {
    items: PdfTocItem[];
    depth: number;
    onJump: (page: number) => void;
}) {
    return (
        <ul className="flex flex-col">
            {items.map((item, i) => (
                <li key={`${item.title}-${i}`}>
                    <button
                        type="button"
                        className={cn(
                            'flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left text-xs text-gray-700 hover:bg-gray-100 dark:text-foreground dark:hover:bg-secondary',
                            item.page == null && 'cursor-default hover:bg-transparent dark:hover:bg-transparent',
                        )}
                        style={{ paddingLeft: 8 + depth * 14 }}
                        disabled={item.page == null}
                        onClick={() => item.page != null && onJump(item.page)}
                        title={item.page != null ? `p.${item.page}` : undefined}
                    >
                        <span className="line-clamp-1 flex-1">{item.title || '—'}</span>
                        {item.page != null && (
                            <span className="shrink-0 text-[10px] tabular-nums text-gray-400 dark:text-muted-foreground">
                                {item.page}
                            </span>
                        )}
                    </button>
                    {item.items?.length ? (
                        <OutlineTree items={item.items} depth={depth + 1} onJump={onJump} />
                    ) : null}
                </li>
            ))}
        </ul>
    );
}

/**
 * Floating TOC button + panel at the PDF's top-left: page/outline navigation.
 * Portaled by PdfCommentsLayer into the comment host container.
 */
export default function PdfTocPanel({
    overlayZIndex = 70,
    gotoPage,
    getPageCount,
    getPageThumbnail,
    renderPageThumbnail,
    getOutline,
    comments,
    onJumpComment,
    onExportComments,
    exportingComments,
}: PdfTocPanelProps) {
    const { t } = useTranslation(['base']);
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState<TocTab>('pages');
    const [pageCount, setPageCount] = useState(0);
    const [outline, setOutline] = useState<PdfTocItem[] | null>(null);
    const [outlineLoading, setOutlineLoading] = useState(false);

    // Close on outside click (the toggle button sits inside root, unaffected).
    const rootRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onPointerDown, true);
        return () => document.removeEventListener('mousedown', onPointerDown, true);
    }, [open]);

    const handleToggle = useCallback(() => {
        setOpen((prev) => {
            const next = !prev;
            if (next) setPageCount(getPageCount());
            return next;
        });
    }, [getPageCount]);

    const showOutlineTab = getOutline != null;
    const showCommentsTab = comments != null;

    // Sync thumbnails are cached (null = none); async results live in state so
    // completion re-renders. Null pages retry the async fallback once per
    // render, deduped by the inflight set.
    const [asyncThumbs, setAsyncThumbs] = useState<Map<number, string | null>>(new Map());
    const inflightRef = useRef(new Set<number>());
    const thumbsRef = useRef(new Map<number, string | null>());
    const getThumb = useCallback((page: number): string | null => {
        const asyncThumb = asyncThumbs.get(page);
        if (asyncThumb) return asyncThumb;
        if (!thumbsRef.current.has(page)) {
            const sync = getPageThumbnail?.(page) ?? null;
            thumbsRef.current.set(page, sync);
            if (!sync && renderPageThumbnail && !inflightRef.current.has(page)) {
                inflightRef.current.add(page);
                void renderPageThumbnail(page).then((url) => {
                    inflightRef.current.delete(page);
                    setAsyncThumbs((prev) => new Map(prev).set(page, url));
                });
            }
        }
        return thumbsRef.current.get(page) ?? null;
    }, [asyncThumbs, getPageThumbnail, renderPageThumbnail]);

    const handleTabChange = useCallback(
        (next: TocTab) => {
            setTab(next);
            if (next === 'pages') {
                setPageCount(getPageCount());
                return;
            }
            if (next !== 'outline') return;
            if (outline || outlineLoading) return;
            setOutlineLoading(true);
            // 12s timeout so an unavailable outline source (streaming/permissions) can't hang loading.
            const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 12000));
            void Promise.race([
                Promise.resolve()
                    .then(() => getOutline?.())
                    .catch((error) => {
                        console.warn('[pdf-toc] outline load failed', error);
                        return null;
                    }),
                timeout,
            ]).then((result) => {
                setOutline(result && result.length ? result : null);
                setOutlineLoading(false);
            });
        },
        [getOutline, getPageCount, outline, outlineLoading],
    );

    const pages = useMemo(() => Array.from({ length: pageCount }, (_, i) => i + 1), [pageCount]);

    // Keep the panel open after jumps for consecutive paging; outside click closes it.
    const navigate = useCallback((page: number) => {
        gotoPage(page);
    }, [gotoPage]);

    if (!showOutlineTab && pageCount === 0 && !open) return null;

    return (
        <div
            ref={rootRef}
            className="absolute left-2 top-2 flex flex-col items-start gap-1.5"
            style={{ zIndex: overlayZIndex + 12 }}
            data-pdf-toc-panel=""
        >
            <button
                type="button"
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200/80 bg-white/90 text-gray-500 shadow-md backdrop-blur-md transition-colors hover:bg-gray-50 hover:text-gray-700 dark:border-border dark:bg-card/90 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
                onClick={handleToggle}
                aria-expanded={open}
                title={t('base:common.pdf_toc_title', '目录')}
            >
                {open ? <X className="h-4 w-4" /> : <ListTree className="h-4 w-4" />}
            </button>
            {open && (
                <div className="pointer-events-auto flex max-h-[60vh] w-72 flex-col overflow-hidden rounded-xl border border-gray-200/90 bg-white/95 shadow-xl backdrop-blur-md dark:border-border dark:bg-card/95">
                    <div
                        className="flex shrink-0 flex-nowrap gap-1 border-b border-gray-100 px-2 py-1.5 dark:border-secondary"
                        role="tablist"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === 'pages'}
                            className={cn(
                                'flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs',
                                tab === 'pages'
                                    ? 'bg-gray-100 font-medium text-gray-800 dark:bg-secondary dark:text-foreground'
                                    : 'text-gray-500 hover:text-gray-700 dark:text-muted-foreground dark:hover:text-foreground',
                            )}
                            onClick={() => handleTabChange('pages')}
                        >
                            <LayoutGrid className="h-3 w-3" />
                            {t('base:common.pdf_toc_pages', '页面')}
                        </button>
                        {showOutlineTab && (
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tab === 'outline'}
                                className={cn(
                                    'flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs',
                                    tab === 'outline'
                                        ? 'bg-gray-100 font-medium text-gray-800 dark:bg-secondary dark:text-foreground'
                                        : 'text-gray-500 hover:text-gray-700 dark:text-muted-foreground dark:hover:text-foreground',
                                )}
                                onClick={() => handleTabChange('outline')}
                            >
                                <ListTree className="h-3 w-3" />
                                {t('base:common.pdf_toc_outline', '章节')}
                            </button>
                        )}
                        {showCommentsTab && (
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tab === 'comments'}
                                className={cn(
                                    'flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs',
                                    tab === 'comments'
                                        ? 'bg-gray-100 font-medium text-gray-800 dark:bg-secondary dark:text-foreground'
                                        : 'text-gray-500 hover:text-gray-700 dark:text-muted-foreground dark:hover:text-foreground',
                                )}
                                onClick={() => handleTabChange('comments')}
                            >
                                <MessageSquare className="h-3 w-3" />
                                {t('base:common.pdf_toc_comments', '批注')}
                            </button>
                        )}
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
                        {tab === 'pages' && (pageCount > 0 ? (
                            <div className="grid grid-cols-3 gap-1.5">
                                {pages.map((page) => {
                                    const thumb = getThumb(page);
                                    return (
                                        <button
                                            key={page}
                                            type="button"
                                            className="group flex flex-col items-center gap-0.5 rounded-md border border-gray-200/70 p-1 transition-colors hover:border-amber-300 hover:bg-amber-50 dark:border-secondary dark:hover:border-amber-500/50 dark:hover:bg-amber-500/10"
                                            onClick={() => navigate(page)}
                                        >
                                            {thumb ? (
                                                <img
                                                    src={thumb}
                                                    alt=""
                                                    className="w-full rounded-sm border border-gray-200/60 dark:border-border"
                                                />
                                            ) : (
                                                <div className="flex aspect-[3/4] w-full items-center justify-center rounded-sm border border-dashed border-gray-200 dark:border-border">
                                                    <span className="text-[10px] text-gray-300 dark:text-muted-foreground/60">…</span>
                                                </div>
                                            )}
                                            <span className="text-[10px] tabular-nums text-gray-500 group-hover:text-amber-700 dark:text-muted-foreground dark:group-hover:text-amber-400">
                                                {page}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="px-2 py-3 text-center text-xs text-gray-400 dark:text-muted-foreground">
                                {t('base:common.pdf_toc_pages_empty', '暂无页面')}
                            </p>
                        ))}
                        {tab === 'outline' && (outlineLoading ? (
                            <p className="px-2 py-3 text-center text-xs text-gray-400 dark:text-muted-foreground">
                                {t('base:common.pdf_toc_loading', '加载中…')}
                            </p>
                        ) : outline ? (
                            <OutlineTree items={outline} depth={0} onJump={navigate} />
                        ) : (
                            <p className="px-2 py-3 text-center text-xs text-gray-400 dark:text-muted-foreground">
                                {t('base:common.pdf_toc_outline_empty', '文档没有章节大纲')}
                            </p>
                        ))}
                        {tab === 'comments' && (comments && comments.length > 0 ? (
                            <div className="flex flex-col gap-1">
                                {onExportComments && (
                                    <div className="flex justify-end px-1">
                                        <button
                                            type="button"
                                            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
                                            onClick={onExportComments}
                                            disabled={exportingComments}
                                            title={t('base:common.pdf_export_comments', '导出 Markdown')}
                                            aria-label={t('base:common.pdf_export_comments', '导出 Markdown')}
                                        >
                                            <Download className="h-3 w-3" />
                                            {exportingComments
                                                ? t('base:common.pdf_export_loading', '导出中…')
                                                : t('base:common.pdf_export_comments', '导出 Markdown')}
                                        </button>
                                    </div>
                                )}
                                {comments.map((comment) => (
                                    <button
                                        key={comment.id}
                                        type="button"
                                        className="flex flex-col gap-0.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-gray-100 dark:hover:bg-secondary"
                                        onClick={() => onJumpComment?.(comment)}
                                        title={comment.quote || t('base:common.pdf_comment_hint', 'View comment')}
                                    >
                                        <span className="flex items-center gap-1.5 text-[10px] text-gray-400 dark:text-muted-foreground">
                                            <span className={cn(
                                                'h-2 w-2 shrink-0 rounded-full',
                                                PDF_HIGHLIGHT_DOT[commentHighlightColor(comment)],
                                            )} />
                                            <span className="tabular-nums">p.{comment.page}</span>
                                            <span className={cn(
                                                'ml-auto',
                                                comment.author === 'agent' ? 'text-sky-500' : 'text-amber-500',
                                            )}>
                                                {comment.author === 'agent'
                                                    ? t('base:common.pdf_comment_author_agent', 'Agent comment')
                                                    : t('base:common.pdf_comment_author_me', 'My comment')}
                                            </span>
                                        </span>
                                        {comment.quote && (
                                            <span className="line-clamp-2 whitespace-pre-wrap break-words text-xs text-gray-700 dark:text-foreground">
                                                {comment.quote}
                                            </span>
                                        )}
                                        {comment.body && (
                                            <span className="block whitespace-pre-wrap break-words text-[11px] leading-relaxed text-gray-500 dark:text-muted-foreground">
                                                {comment.body}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p className="px-2 py-3 text-center text-xs text-gray-400 dark:text-muted-foreground">
                                {t('base:common.pdf_toc_comments_empty', '暂无批注')}
                            </p>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
