import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Send, Sparkles, StopCircle, Trash2, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { ChatContext } from 'chat-list/store/chatContext';
import { Button } from 'chat-list/components/ui/button';
import { Textarea } from 'chat-list/components/ui/textarea';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from 'chat-list/components/ui/dialog';
import MarkdownPlain from 'chat-list/components/markdown/plain';
import { chatActions } from 'chat-list/store/chat-adapter';
import { cn } from 'chat-list/lib/utils';
import PdfCommentsNav from './pdf-comments-nav';
import PdfCommentCard from './pdf-comment-card';
import PdfTocPanel, { type PdfTocItem } from './pdf-toc-panel';
import type { PreviewDocAnchor } from './types';
import {
    clearPdfAnnotationTarget,
    collectShadowRoots,
    findPdfPage,
    findQuoteRects,
    setPdfAnnotationTarget,
    type PdfQuickActionKind,
    type PdfQuickActionOptions,
} from 'chat-list/workspace-preview/pdf-annotation-bridge';
import { getDefaultTranslateTarget } from 'chat-list/data/translate/languages';
import {
    commentHighlightColor,
    pdfCommentsExportPath,
    pdfCommentsPath,
    PDF_HIGHLIGHT_BG,
    PDF_HIGHLIGHT_COLORS,
    PDF_HIGHLIGHT_SWATCH,
    removePdfComment,
    savePdfComment,
    tryReadPdfComments,
    type PdfComment,
    type PdfHighlightColor,
    type PdfSelectionAnchor,
} from 'chat-list/workspace-preview/pdf-comments';
import { normalizeAnchorPath } from 'chat-list/workspace-preview/preview-anchor';
import { buildPdfCommentsMarkdown } from './pdf-comments-export';
import { getProjectFileService } from 'chat-list/service/file';
import { show, fail } from 'chat-list/components/ui/use-toast';
import { copyByClipboard } from 'chat-list/utils';

/**
 * PDF comment overlay: draws sidecar comments (highlights + hover card +
 * edit/delete/send-to-chat) and hosts new comments from the selection toolbar.
 *
 * The highlight layer and editor popover render into document.body (fixed) to
 * avoid clipping by the PDF's scroll containers; positions are recomputed on
 * scroll / zoom / lazy page load.
 */

interface CommentBox {
    key: string;
    id: string;
    index: number;
    left: number;
    top: number;
    width: number;
    height: number;
}

interface Point {
    x: number;
    y: number;
}

interface ViewportRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

/**
 * Snap highlight rects vertically to the glyph boxes of same-line text spans.
 *
 * Browser selection line boxes follow line-height (~40% taller than pdf.js
 * text-layer spans and shifted up), so using them misaligns highlights with
 * visible text. A same-line span is found by "line-box center inside span +
 * horizontal overlap" and its bounds replace the rect's top/bottom.
 * Horizontal Chrome textLayer scaleX math is accurate, so it's left as-is.
 */
function snapRectsToTextLines(pageEl: Element, rects: ViewportRect[]): void {
    const layer = pageEl.querySelector('.textLayer');
    if (!layer) return;
    const spans = Array.from(layer.querySelectorAll('span'))
        .map((span) => span.getBoundingClientRect())
        .filter((span) => span.width > 0 && span.height > 0);
    if (spans.length === 0) return;
    rects.forEach((rect) => {
        const right = rect.left + rect.width;
        const midY = rect.top + rect.height / 2;
        // Prefer spans horizontally overlapping the rect (selection body);
        // inter-line carets fall back to any same-line span so line-box
        // height doesn't poke into the adjacent line.
        let hitTop = Infinity;
        let hitBottom = -Infinity;
        let lineTop = Infinity;
        let lineBottom = -Infinity;
        for (const span of spans) {
            if (midY < span.top || midY > span.bottom) continue;
            if (span.top < lineTop) lineTop = span.top;
            if (span.bottom > lineBottom) lineBottom = span.bottom;
            if (span.left >= right || span.right <= rect.left) continue;
            if (span.top < hitTop) hitTop = span.top;
            if (span.bottom > hitBottom) hitBottom = span.bottom;
        }
        const top = hitTop !== Infinity ? hitTop : lineTop;
        const bottom = hitTop !== Infinity ? hitBottom : lineBottom;
        if (top === Infinity || bottom <= top) return;
        rect.top = top;
        rect.height = bottom - top;
    });
}

type EditorState =
    | { mode: 'new'; anchor: PdfSelectionAnchor; point: Point }
    | { mode: 'edit'; comment: PdfComment; point: Point; locateFailed?: boolean };

export interface PdfCommentsLayerProps {
    /** Project-relative path of the current PDF (locates the comment sidecar). */
    filePath: string;
    /** Container wrapping the PDF viewer, used to query page DOM and coordinates. */
    containerRef: React.RefObject<HTMLElement | null>;
    /** `#p=` / `#c=` anchors from messages. */
    anchor?: PreviewDocAnchor;
    anchorSeq?: number;
    /** Jump to a page (used when the comment's page isn't rendered yet). */
    onRequestPage?: (page: number) => void;
    /**
     * Highlight layer z-index, fixed at 30: above viewer internals
     * (max z-index 20 inside renderer-pdf), below Dialog overlays (z-50) and
     * below the title toolbar (.filumo-toolbar is 40, see
     * file-viewer-preview-panel.css) so highlights don't paint over the title.
     * Re-check nav rail (+10) and TOC panel (+12) when changing it.
     */
    overlayZIndex?: number;
    /**
     * Whether the highlight layer portals to document.body (default true).
     * Fullscreen must pass false: the fullscreen panel is z-200 with its own
     * stacking context, so a body-portaled layer would need z > 200 to cover
     * it — which could then never be covered by the in-panel title toolbar.
     * Rendered in place, the layer is a local z-30 that toolbar 40 / rail 40 /
     * TOC 42 all sit above.
     */
    portalToBody?: boolean;
    /** Outline provider; passing it enables the outline tab in the TOC panel. */
    getPdfOutline?: () => Promise<PdfTocItem[] | null> | PdfTocItem[] | null;
    /** Async page thumbnail fallback (for lazily rendered pages without a canvas). */
    renderPageThumbnail?: (page: number) => Promise<string | null>;
}

const MIN_BOX_PX = 2;
const POPOVER_WIDTH = 340;
const POPOVER_ESTIMATED_HEIGHT = 300;

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

function layoutKey(list: CommentBox[]): string {
    return list
        .map((box) => `${box.key}@${Math.round(box.left)}:${Math.round(box.top)}:${Math.round(box.width)}:${Math.round(box.height)}`)
        .join('|');
}

/** Screen position of the selection end, for the new-comment popover. */
function resolveAnchorPoint(root: HTMLElement | null, anchor: PdfSelectionAnchor): Point {
    const pageEl = findPdfPage(root, anchor.page);
    const last = anchor.rects[anchor.rects.length - 1];
    if (!pageEl || !last) return { x: window.innerWidth / 2, y: 120 };
    const rect = pageEl.getBoundingClientRect();
    return {
        x: rect.left + (last.x + last.w / 2) * rect.width,
        y: rect.top + (last.y + last.h) * rect.height,
    };
}

/** Screen position of the comment's first line, for the editor popover. */
function resolveCommentPoint(root: HTMLElement | null, comment: PdfComment): Point {
    const pageEl = findPdfPage(root, comment.page);
    const first = comment.rects[0];
    if (!pageEl || !first) return { x: window.innerWidth / 2, y: 120 };
    const rect = pageEl.getBoundingClientRect();
    return {
        x: rect.left + (first.x + first.w / 2) * rect.width,
        y: rect.top + (first.y + first.h) * rect.height,
    };
}

function placePopover(point: Point): { left: number; top: number } {
    return {
        left: clamp(point.x - POPOVER_WIDTH / 2, 8, Math.max(8, window.innerWidth - POPOVER_WIDTH - 8)),
        top: clamp(point.y + 12, 8, Math.max(8, window.innerHeight - POPOVER_ESTIMATED_HEIGHT - 8)),
    };
}

const HOVER_CARD_WIDTH = 280;
const HOVER_CARD_ESTIMATED_HEIGHT = 260;

/**
 * Hover card for highlight hover: anchored right of the selection's union box
 * (flips left when it doesn't fit), top-aligned — it never covers the
 * commented text.
 */
function placeHoverCard(box: CommentBox): { left: number; top: number } {
    const flip = box.left + box.width + 12 + HOVER_CARD_WIDTH > window.innerWidth - 8;
    return {
        left: flip ? box.left - 12 - HOVER_CARD_WIDTH : box.left + box.width + 12,
        top: clamp(box.top, 8, Math.max(8, window.innerHeight - HOVER_CARD_ESTIMATED_HEIGHT - 8)),
    };
}

export default function PdfCommentsLayer({
    filePath,
    containerRef,
    anchor,
    anchorSeq,
    onRequestPage,
    overlayZIndex = 30,
    portalToBody = true,
    getPdfOutline,
    renderPageThumbnail,
}: PdfCommentsLayerProps) {
    const { t } = useTranslation(['base']);
    // One-shot model call (bypasses agent turns): used by selection quick AI actions.
    const { chat } = useContext(ChatContext);
    const [comments, setComments] = useState<PdfComment[]>([]);
    const [boxes, setBoxes] = useState<CommentBox[]>([]);
    const [hoverId, setHoverId] = useState<string | null>(null);
    // Highlight → card hover grace timer: entering the card within 120ms keeps it open.
    const hoverCloseTimerRef = useRef<number | null>(null);
    const [editor, setEditor] = useState<EditorState | null>(null);
    const [body, setBody] = useState('');
    // Semantic highlight color for new/edited comments (agent comments can't be recolored)
    const [highlightColor, setHighlightColor] = useState<PdfHighlightColor>('yellow');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [exporting, setExporting] = useState(false);
    // Quick AI dialog state; `language` is the translate target shown in the title.
    const [quickAi, setQuickAi] = useState<{
        kind: PdfQuickActionKind;
        anchor: PdfSelectionAnchor;
        content: string;
        done: boolean;
        errMsg?: string;
        language?: string;
    } | null>(null);
    const stopQuickAiRef = useRef<(() => void) | null>(null);
    const layoutKeyRef = useRef('');
    const appliedAnchorRef = useRef('');
    // Nav rail mount point: portaled into the (relative) comment host so it follows the preview panel.
    const [navHost, setNavHost] = useState<HTMLElement | null>(null);

    useEffect(() => {
        setNavHost(containerRef.current);
    }, [containerRef]);

    const commentById = useMemo(() => {
        const map = new Map<string, PdfComment>();
        comments.forEach((comment) => map.set(comment.id, comment));
        return map;
    }, [comments]);

    // Snapshot of applied comments: refresh paths diff against it to skip no-op re-renders.
    const commentsSnapshotRef = useRef('');

    const applyComments = useCallback((list: PdfComment[]) => {
        const snapshot = JSON.stringify(list);
        if (snapshot === commentsSnapshotRef.current) return;
        commentsSnapshotRef.current = snapshot;
        setComments(list);
    }, []);

    const reload = useCallback(async () => {
        // On read failure (null) keep current comments instead of wiping the UI.
        const list = await tryReadPdfComments(filePath);
        if (list) applyComments(list);
    }, [filePath, applyComments]);

    useEffect(() => {
        void reload();
    }, [reload]);

    // Sidecar refresh is event-driven via two channels:
    // 1) agent pdf_add_comments / pdf_remove_comment results — first write may
    //    create the comments/<dir>/ directory, which fs.watch often misses,
    //    so tool-result events are the primary channel;
    // 2) writes from other windows / external edits (file watcher).
    useEffect(() => {
        const sidecar = pdfCommentsPath(filePath);
        const onAgentWrite = () => {
            void reload();
        };
        const onFileWatch = (event: Event) => {
            const changed = (event as CustomEvent)?.detail?.path;
            if (!sidecar || !changed || normalizeAnchorPath(changed) !== sidecar) return;
            void reload();
        };
        window.addEventListener('pdf_comments_changed', onAgentWrite);
        window.addEventListener('file_watcher_change', onFileWatch);
        return () => {
            window.removeEventListener('pdf_comments_changed', onAgentWrite);
            window.removeEventListener('file_watcher_change', onFileWatch);
        };
    }, [filePath, reload]);

    const closeEditor = useCallback(() => {
        setEditor(null);
        setBody('');
        setError('');
        setHighlightColor('yellow');
    }, []);

    const annotateSelection = useCallback((selection: PdfSelectionAnchor) => {
        setHoverId(null);
        setError('');
        setBody('');
        setHighlightColor('yellow');
        setEditor({
            mode: 'new',
            anchor: selection,
            point: resolveAnchorPoint(containerRef.current, selection),
        });
    }, [containerRef]);

    // Quick AI action: calls the model directly instead of an agent turn,
    // reusing the selection rects as-is.
    const handleQuickAction = useCallback((anchor: PdfSelectionAnchor, action: PdfQuickActionKind, options?: PdfQuickActionOptions) => {
        // Translate target language: falls back to the UI language; display
        // name comes from the language namespace.
        const targetLanguage = action === 'translate'
            ? (options?.targetLanguage || getDefaultTranslateTarget())
            : undefined;
        const instruction = t(`base:common.pdf_quick_${action}_prompt`, {
            language: targetLanguage ? t(`language:${targetLanguage}`) : undefined,
            defaultValue: '',
        });
        const prompt = [instruction, '', `> ${anchor.quote}`].join('\n');
        setQuickAi({ kind: action, anchor, content: '', done: false, language: targetLanguage });
        stopQuickAiRef.current = null;
        void chat?.({
            sessionId: uuidv4(),
            source: 'pdf_quick_action',
            stream: true,
            messages: [{ role: 'user', content: prompt }],
        }, (done, result, stop) => {
            if (!stopQuickAiRef.current) stopQuickAiRef.current = stop;
            // result.content is the accumulated full text (a trailing delta can
            // still arrive with the final done callback); replace wholesale
            // instead of appending deltas to avoid duplicated text.
            const full = result?.content || '';
            if (full) {
                setQuickAi((prev) => (prev ? { ...prev, content: full } : prev));
            }
            if (done) {
                stopQuickAiRef.current = null;
                setQuickAi((prev) => (prev ? { ...prev, done: true } : prev));
            }
        }).catch((err: any) => {
            stopQuickAiRef.current = null;
            setQuickAi((prev) => (prev ? { ...prev, done: true, errMsg: err?.message || String(err) } : prev));
        });
    }, [chat, t]);

    const handleStopQuickAi = useCallback(() => {
        stopQuickAiRef.current?.();
        stopQuickAiRef.current = null;
        setQuickAi((prev) => (prev ? { ...prev, done: true } : prev));
    }, []);

    const handleCloseQuickAi = useCallback(() => {
        stopQuickAiRef.current?.();
        stopQuickAiRef.current = null;
        setQuickAi(null);
    }, []);

    const handleSaveQuickAi = useCallback(async () => {
        if (!quickAi) return;
        const body = quickAi.content.trim();
        if (!body) return;
        try {
            const next = await savePdfComment(filePath, {
                id: uuidv4(),
                page: quickAi.anchor.page,
                rects: quickAi.anchor.rects,
                quote: quickAi.anchor.quote,
                prefix: quickAi.anchor.prefix,
                suffix: quickAi.anchor.suffix,
                body,
                author: 'agent',
                createdAt: new Date().toISOString(),
                resolved: false,
            });
            applyComments(next);
            show(t('base:common.pdf_quick_done', 'AI 批注已添加'), 2000);
            setQuickAi(null);
        } catch (err) {
            console.warn('[pdf-comments] save quick AI comment failed', err);
            fail(t('base:common.pdf_comment_failed', 'Failed to save the comment'), 3000);
        }
    }, [quickAi, filePath, applyComments, t]);

    // Register as the selection toolbar's annotate entry; only the open PDF accepts comments.
    useEffect(() => {
        setPdfAnnotationTarget({ filePath, annotateSelection, quickAction: handleQuickAction });
        return () => clearPdfAnnotationTarget(filePath);
    }, [filePath, annotateSelection, handleQuickAction]);

    const recompute = useCallback(() => {
        const root = containerRef.current;
        if (!root || comments.length === 0) {
            if (layoutKeyRef.current !== '') {
                layoutKeyRef.current = '';
                setBoxes([]);
            }
            return;
        }
        const next: CommentBox[] = [];
        comments.forEach((comment) => {
            const pageEl = findPdfPage(root, comment.page);
            if (!pageEl) return;
            const pageRect = pageEl.getBoundingClientRect();
            if (pageRect.width <= 0 || pageRect.height <= 0) return;
            // Agent comments store no rects; locate dynamically from the quote.
            const effectiveRects = comment.rects.length > 0
                ? comment.rects
                : findQuoteRects(pageEl, comment.quote, comment.prefix, comment.suffix);
            if (effectiveRects.length === 0) return;
            const viewportRects: ViewportRect[] = effectiveRects.map((rect) => ({
                left: pageRect.left + rect.x * pageRect.width,
                top: pageRect.top + rect.y * pageRect.height,
                width: rect.w * pageRect.width,
                height: rect.h * pageRect.height,
            }));
            snapRectsToTextLines(pageEl, viewportRects);
            viewportRects.forEach((rect, index) => {
                const left = Math.max(rect.left, pageRect.left);
                const top = Math.max(rect.top, pageRect.top);
                const right = Math.min(rect.left + rect.width, pageRect.right);
                const bottom = Math.min(rect.top + rect.height, pageRect.bottom);
                const width = right - left;
                const height = bottom - top;
                if (width < MIN_BOX_PX || height < MIN_BOX_PX) return;
                next.push({
                    key: `${comment.id}:${index}`,
                    id: comment.id,
                    index,
                    left,
                    top,
                    width,
                    height,
                });
            });
        });
        const key = layoutKey(next);
        if (key === layoutKeyRef.current) return;
        layoutKeyRef.current = key;
        setBoxes(next);
    }, [comments, containerRef]);

    /**
     * Whether a comment can be located on the page: yes with stored rects;
     * otherwise by finding the quote in the textLayer. Returns true while the
     * page isn't rendered yet to avoid false negatives.
     */
    const canLocateComment = useCallback((comment: PdfComment): boolean => {
        if (comment.rects.length > 0) return true;
        const pageEl = findPdfPage(containerRef.current, comment.page);
        if (!pageEl) return true;
        return findQuoteRects(pageEl, comment.quote, comment.prefix, comment.suffix).length > 0;
    }, [containerRef]);

    // Scroll / zoom / lazy page load all shift highlights; recompute throttled
    // via rAF. @file-viewer pages live in shadow DOM: scroll and mutations in
    // shadow trees don't reach light-DOM observers, so each shadowRoot gets
    // its own listeners.
    useEffect(() => {
        const root = containerRef.current;
        if (!root) return;
        let frame = 0;
        const schedule = () => {
            if (frame) return;
            frame = window.requestAnimationFrame(() => {
                frame = 0;
                recompute();
            });
        };

        const seenShadowRoots = new WeakSet<ShadowRoot>();
        const shadowCleanups: Array<() => void> = [];
        const ensureShadowObservers = () => {
            for (const shadowRoot of collectShadowRoots(root)) {
                if (seenShadowRoots.has(shadowRoot)) continue;
                seenShadowRoots.add(shadowRoot);
                shadowRoot.addEventListener('scroll', schedule, true);
                const observer = typeof MutationObserver !== 'undefined'
                    ? new MutationObserver(schedule)
                    : null;
                observer?.observe(shadowRoot, { childList: true, subtree: true, attributes: true });
                shadowCleanups.push(() => {
                    shadowRoot.removeEventListener('scroll', schedule, true);
                    observer?.disconnect();
                });
            }
        };

        recompute();
        ensureShadowObservers();

        root.addEventListener('scroll', schedule, true);
        window.addEventListener('resize', schedule);
        const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
        resizeObserver?.observe(root);
        // Re-discover shadow trees when FileViewer mounts / hosts enter the light DOM.
        const mutationObserver = typeof MutationObserver !== 'undefined'
            ? new MutationObserver(() => {
                ensureShadowObservers();
                schedule();
            })
            : null;
        mutationObserver?.observe(root, { childList: true, subtree: true });
        return () => {
            if (frame) window.cancelAnimationFrame(frame);
            root.removeEventListener('scroll', schedule, true);
            window.removeEventListener('resize', schedule);
            resizeObserver?.disconnect();
            mutationObserver?.disconnect();
            shadowCleanups.forEach((cleanup) => cleanup());
        };
    }, [recompute, containerRef]);

    /** Scroll to a page (flip first, retry until rendered, then center). */
    const scrollToPage = useCallback((page: number): (() => void) => {
        onRequestPage?.(page);
        let timer: number | undefined;
        const focus = (attempt: number) => {
            const pageEl = findPdfPage(containerRef.current, page);
            if (!pageEl && attempt < 3) {
                timer = window.setTimeout(() => focus(attempt + 1), 300);
                return;
            }
            pageEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            setHoverId(null);
        };
        focus(0);
        return () => {
            if (timer) window.clearTimeout(timer);
        };
    }, [containerRef, onRequestPage]);

    /** Scroll to a comment without opening the editor; used by the nav rail. */
    const scrollToComment = useCallback((comment: PdfComment): (() => void) => (
        scrollToPage(comment.page)
    ), [scrollToPage]);

    /** Capture a thumbnail from a rendered page's canvas (112px-wide JPEG; null if unavailable). */
    const getPageThumbnail = useCallback((page: number): string | null => {
        const pageEl = findPdfPage(containerRef.current, page);
        const canvas = pageEl?.querySelector('canvas') as HTMLCanvasElement | null;
        if (!canvas || !canvas.width || !canvas.height) return null;
        try {
            const thumb = document.createElement('canvas');
            const targetWidth = 112;
            thumb.width = targetWidth;
            thumb.height = Math.max(1, Math.round((canvas.height / canvas.width) * targetWidth));
            const ctx = thumb.getContext('2d');
            if (!ctx) return null;
            ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
            return thumb.toDataURL('image/jpeg', 0.7);
        } catch (_) {
            return null;
        }
    }, [containerRef]);

    /** Jump to a comment and open the editor; used by the `#c=` anchor. */
    const focusComment = useCallback((comment: PdfComment): (() => void) => {
        onRequestPage?.(comment.page);
        let timer: number | undefined;
        const focus = (attempt: number) => {
            const root = containerRef.current;
            const pageEl = findPdfPage(root, comment.page);
            if (!pageEl && attempt < 3) {
                timer = window.setTimeout(() => focus(attempt + 1), 300);
                return;
            }
            pageEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            setHoverId(null);
            setError('');
            setBody(comment.body || '');
            setHighlightColor(commentHighlightColor(comment));
            setEditor({
                mode: 'edit',
                comment,
                point: resolveCommentPoint(containerRef.current, comment),
                locateFailed: !canLocateComment(comment),
            });
        };
        focus(0);
        return () => {
            if (timer) window.clearTimeout(timer);
        };
    }, [canLocateComment, containerRef, onRequestPage]);

    useEffect(() => {
        const commentId = anchor?.commentId;
        if (!commentId) return;
        const requestKey = String(anchorSeq ?? 0);
        if (appliedAnchorRef.current === requestKey) return;
        const comment = comments.find((item) => item.id === commentId);
        if (!comment) return;
        appliedAnchorRef.current = requestKey;
        return focusComment(comment);
    }, [anchor, anchorSeq, comments, focusComment]);

    const openCommentEditor = useCallback((comment: PdfComment, point: Point) => {
        setHoverId(null);
        setError('');
        setBody(comment.body || '');
        setHighlightColor(commentHighlightColor(comment));
        setEditor({ mode: 'edit', comment, point, locateFailed: !canLocateComment(comment) });
    }, [canLocateComment]);

    const handleSave = useCallback(async () => {
        if (!editor) return;
        const text = body.trim();
        if (!text) return;
        setSaving(true);
        setError('');
        try {
            const next = editor.mode === 'new'
                ? await savePdfComment(filePath, {
                    id: uuidv4(),
                    page: editor.anchor.page,
                    rects: editor.anchor.rects,
                    quote: editor.anchor.quote,
                    prefix: editor.anchor.prefix,
                    suffix: editor.anchor.suffix,
                    body: text,
                    author: 'me',
                    color: highlightColor,
                    createdAt: new Date().toISOString(),
                    resolved: false,
                })
                : await savePdfComment(filePath, {
                    ...editor.comment,
                    body: text,
                    // agent comments keep their original color
                    color: editor.comment.author === 'agent' ? editor.comment.color : highlightColor,
                    updatedAt: new Date().toISOString(),
                });
            applyComments(next);
            closeEditor();
        } catch (err) {
            console.warn('[pdf-comments] save failed', err);
            setError(t('base:common.pdf_comment_failed', 'Failed to save the comment'));
        } finally {
            setSaving(false);
        }
    }, [applyComments, body, closeEditor, editor, filePath, highlightColor, t]);

    const handleDelete = useCallback(async () => {
        if (!editor || editor.mode !== 'edit') return;
        setSaving(true);
        setError('');
        try {
            const next = await removePdfComment(filePath, editor.comment.id);
            applyComments(next);
            closeEditor();
        } catch (err) {
            console.warn('[pdf-comments] delete failed', err);
            setError(t('base:common.pdf_comment_failed', 'Failed to save the comment'));
        } finally {
            setSaving(false);
        }
    }, [applyComments, closeEditor, editor, filePath, t]);

    // Send a comment message: quote + body + a `#p=&c=` backlink that locates
    // the comment when clicked. New comments are saved first to obtain an id.
    const sendCommentMessage = useCallback(async (
        page: number,
        quote: string,
        commentId: string,
        text: string,
    ) => {
        const link = `[p.${page}](${filePath}#p=${page}&c=${commentId})`;
        const content = [
            t('base:common.pdf_comment_send_prompt', 'Please respond based on my comment in the PDF:'),
            '',
            `> ${quote}`,
            '',
            text,
            '',
            link,
        ].join('\n');
        await chatActions.sendMsg?.({
            _id: uuidv4(),
            type: 'text',
            content,
            position: 'right',
            role: 'user',
        });
    }, [chatActions, filePath, t]);

    const handleSendToChat = useCallback(async () => {
        if (!editor) return;
        const text = body.trim();
        if (!text) return;
        setSaving(true);
        setError('');
        try {
            let page: number;
            let quote: string;
            let commentId: string;
            if (editor.mode === 'edit') {
                ({ page } = editor.comment);
                quote = editor.comment.quote;
                commentId = editor.comment.id;
            } else {
                const newComment: PdfComment = {
                    id: uuidv4(),
                    page: editor.anchor.page,
                    rects: editor.anchor.rects,
                    quote: editor.anchor.quote,
                    prefix: editor.anchor.prefix,
                    suffix: editor.anchor.suffix,
                    body: text,
                    author: 'me',
                    color: highlightColor,
                    createdAt: new Date().toISOString(),
                    resolved: false,
                };
                const next = await savePdfComment(filePath, newComment);
                applyComments(next);
                page = newComment.page;
                quote = newComment.quote;
                commentId = newComment.id;
            }
            await sendCommentMessage(page, quote, commentId, text);
            closeEditor();
        } catch (err) {
            console.warn('[pdf-comments] send to chat failed', err);
            setError(t('base:common.pdf_comment_send_failed', 'Failed to send to chat'));
        } finally {
            setSaving(false);
        }
    }, [applyComments, body, closeEditor, editor, filePath, highlightColor, sendCommentMessage, t]);

    useEffect(() => {
        if (!editor) return undefined;
        const handleMouseDown = (event: MouseEvent) => {
            const element = event.target as HTMLElement | null;
            if (element?.closest('[data-pdf-comment-editor]')) return;
            if (element?.closest('[data-pdf-comment-box]')) return;
            closeEditor();
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') closeEditor();
        };
        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [editor, closeEditor]);

    const navComments = useMemo(
        () => [...comments].sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0)),
        [comments],
    );

    // Export comments to the project comments/ dir (same dir/name as the
    // sidecar) and copy to the clipboard for pasting into write-ups.
    const handleExportComments = useCallback(async () => {
        if (exporting || navComments.length === 0) return;
        setExporting(true);
        try {
            const markdown = buildPdfCommentsMarkdown(filePath, navComments, t);
            const outPath = pdfCommentsExportPath(filePath);
            await getProjectFileService().writeText(outPath, markdown);
            let copied = false;
            try {
                copied = await copyByClipboard(markdown);
            } catch (copyErr) {
                console.warn('[pdf-comments] clipboard copy failed', copyErr);
            }
            if (copied) {
                show(t('base:common.pdf_export_done', '已导出到 {{path}}，Markdown 已复制到剪贴板', { path: outPath }), 3000);
            } else {
                show(t('base:common.pdf_export_done_no_clip', '已导出到 {{path}}', { path: outPath }), 3000);
            }
        } catch (err: any) {
            console.warn('[pdf-comments] export failed', err);
            fail(t('base:common.pdf_export_failed', '导出失败：{{msg}}', { msg: err?.message || String(err) }), 3000);
        } finally {
            setExporting(false);
        }
    }, [exporting, navComments, filePath, t]);

    const hoverComment = useMemo(() => {
        if (!hoverId) return null;
        return commentById.get(hoverId) ?? null;
    }, [commentById, hoverId]);

    // Anchor on the comment's full selection: the box unions all highlight
    // rects so the card sits right of the rightmost highlighted line, aligned
    // to the topmost one; box recomputes keep the card following while
    // scrolling.
    const hoverAnchorBox = useMemo(() => {
        if (!hoverId) return null;
        let anchor: CommentBox | null = null;
        for (const box of boxes) {
            if (box.id !== hoverId) continue;
            if (!anchor) {
                anchor = { ...box };
                continue;
            }
            const right = Math.max(anchor.left + anchor.width, box.left + box.width);
            const bottom = Math.max(anchor.top + anchor.height, box.top + box.height);
            anchor.left = Math.min(anchor.left, box.left);
            anchor.top = Math.min(anchor.top, box.top);
            anchor.width = right - anchor.left;
            anchor.height = bottom - anchor.top;
        }
        return anchor;
    }, [boxes, hoverId]);

    const clearHoverClose = useCallback(() => {
        if (hoverCloseTimerRef.current != null) {
            window.clearTimeout(hoverCloseTimerRef.current);
            hoverCloseTimerRef.current = null;
        }
    }, []);

    const scheduleHoverClose = useCallback(() => {
        clearHoverClose();
        hoverCloseTimerRef.current = window.setTimeout(() => {
            hoverCloseTimerRef.current = null;
            setHoverId(null);
        }, 120);
    }, [clearHoverClose]);

    useEffect(() => () => clearHoverClose(), [clearHoverClose]);

    // Scroll-driven active comment: highlight nearest the viewport center (hover wins inside the rail).
    const activeNavIndex = useMemo(() => {
        if (navComments.length === 0) return null;
        const firstBoxByComment = new Map<string, CommentBox>();
        boxes.forEach((box) => {
            if (box.index === 0 && !firstBoxByComment.has(box.id)) firstBoxByComment.set(box.id, box);
        });
        const mid = (typeof window !== 'undefined' ? window.innerHeight : 0) / 2;
        let bestIndex: number | null = null;
        let bestDist = Number.POSITIVE_INFINITY;
        navComments.forEach((comment, index) => {
            const box = firstBoxByComment.get(comment.id);
            if (!box) return;
            const dist = Math.abs(box.top + box.height / 2 - mid);
            if (dist < bestDist) {
                bestDist = dist;
                bestIndex = index;
            }
        });
        return bestIndex;
    }, [navComments, boxes]);

    const editorComment = editor?.mode === 'edit' ? editor.comment : null;
    const editorPage = editor?.mode === 'new' ? editor.anchor.page : editorComment?.page;
    const editorQuote = editor?.mode === 'new' ? editor.anchor.quote : editorComment?.quote || '';
    const hoverCardPos = hoverAnchorBox ? placeHoverCard(hoverAnchorBox) : null;

    // No early return when there are no comments: the TOC panel must always be
    // available; the highlight layer is invisible without boxes and the rail /
    // editor popover have their own empty states.

    const overlay = (
        <div className="pointer-events-none fixed inset-0" style={{ zIndex: overlayZIndex }}>
            {boxes.map((box) => {
                const comment = commentById.get(box.id);
                if (!comment) return null;
                const active = editorComment?.id === comment.id;
                return (
                    <button
                        key={box.key}
                        type="button"
                        data-pdf-comment-box=""
                        className={cn(
                            // No underline border: rects snap to text lines and
                            // line-height drift would draw lines over text; the
                            // translucent semantic color alone marks the area.
                            'absolute pointer-events-auto rounded-[2px] transition-colors',
                            PDF_HIGHLIGHT_BG[commentHighlightColor(comment)],
                            active && 'ring-2 ring-amber-400/60',
                        )}
                        style={{
                            left: `${box.left}px`,
                            top: `${box.top}px`,
                            width: `${box.width}px`,
                            height: `${box.height}px`,
                        }}
                        onMouseEnter={() => {
                            clearHoverClose();
                            setHoverId(box.id);
                        }}
                        onMouseLeave={scheduleHoverClose}
                        onClick={(event) => {
                            event.stopPropagation();
                            clearHoverClose();
                            setHoverId(null);
                            openCommentEditor(comment, { x: event.clientX, y: event.clientY });
                        }}
                        aria-label={t('base:common.pdf_comment_hint', 'View comment')}
                    />
                );
            })}
        </div>
    );

    // Hover card is a fixed top-level element like the editor popover: inside
    // the overlay it couldn't out-rank the rail (overlayZIndex+10) and would be
    // covered for right-side highlights; +14 sits above rail(+10)/TOC(+12),
    // below dialog overlays (z-50).
    const hoverCard = hoverComment && hoverCardPos && (
        <div
            data-pdf-comment-hover-card=""
            className="pointer-events-auto fixed"
            style={{ left: `${hoverCardPos.left}px`, top: `${hoverCardPos.top}px`, zIndex: overlayZIndex + 14 }}
            onMouseEnter={clearHoverClose}
            onMouseLeave={scheduleHoverClose}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
        >
            <PdfCommentCard comment={hoverComment} />
        </div>
    );

    const editorPopover = editor && (
        <div
            data-pdf-comment-editor=""
            className="fixed rounded-xl border border-gray-200/90 bg-white/95 p-3 shadow-xl backdrop-blur-md dark:border-border dark:bg-card/95"
            style={{
                zIndex: 100001,
                width: `${POPOVER_WIDTH}px`,
                ...placePopover(editor.point),
            }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
        >
            <div className="mb-2 flex items-center justify-between text-xs text-gray-500 dark:text-muted-foreground">
                <span>
                    {editor.mode === 'new'
                        ? t('base:common.pdf_comment_new', 'Add comment')
                        : t('base:common.pdf_comment_page', 'Page {{page}}', { page: editorPage })}
                    {editor.mode === 'edit' && editorComment?.author === 'agent'
                        ? ` · ${t('base:common.pdf_comment_author_agent', 'Agent comment')}`
                        : ''}
                </span>
                <button
                    type="button"
                    className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-accent dark:hover:text-foreground"
                    onClick={closeEditor}
                    aria-label={t('base:common.cancel', 'Cancel')}
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>
            {editorQuote && (
                <p className="mb-2 max-h-[64px] overflow-y-auto whitespace-pre-wrap rounded-md bg-gray-100/80 px-2 py-1.5 text-xs leading-relaxed text-gray-600 dark:bg-secondary dark:text-muted-foreground">
                    {editorQuote}
                </p>
            )}
            {editor.mode === 'edit' && editor.locateFailed && (
                <p className="mb-2 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                    {t('base:common.pdf_comment_unlocated', 'The quoted text was not found on this page, so no highlight is shown.')}
                </p>
            )}
            {/* Semantic color legend: yellow=key point, green=method, blue=data, red=doubtful;
                agent comments can't be recolored */}
            {(editor.mode === 'new' || editor.comment.author !== 'agent') && (
                <div className="mb-2 flex items-center gap-2">
                    {PDF_HIGHLIGHT_COLORS.map((key) => (
                        <button
                            key={key}
                            type="button"
                            aria-label={key}
                            className={cn(
                                'h-4 w-4 rounded-full transition-all',
                                PDF_HIGHLIGHT_SWATCH[key],
                                highlightColor === key
                                    ? 'ring-2 ring-gray-400 ring-offset-1 dark:ring-gray-300 dark:ring-offset-transparent'
                                    : 'opacity-60 hover:opacity-100',
                            )}
                            onClick={() => setHighlightColor(key)}
                        />
                    ))}
                </div>
            )}
            <Textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder={t('base:common.pdf_comment_placeholder', 'Write a comment…')}
                className="mb-2 min-h-[72px] rounded-lg text-sm"
                autoFocus
            />
            {error && <p className="mb-2 text-xs text-red-500">{error}</p>}
            <div className="flex items-center justify-between gap-2">
                {editor.mode === 'edit' ? (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-lg border-red-400/40 text-red-500 hover:bg-red-500/10"
                        disabled={saving}
                        onClick={handleDelete}
                    >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        {t('base:common.delete', 'Delete')}
                    </Button>
                ) : <span />}
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-lg"
                        disabled={saving || !body.trim()}
                        onClick={handleSendToChat}
                    >
                        <Send className="mr-1 h-3.5 w-3.5" />
                        {t('base:common.pdf_comment_send', 'Send to chat')}
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        className="rounded-lg"
                        disabled={saving || !body.trim()}
                        onClick={handleSave}
                    >
                        {t('base:common.save', 'Save')}
                    </Button>
                </div>
            </div>
        </div>
    );

    const navPortal = navHost && navComments.length > 0
        ? createPortal(
            <PdfCommentsNav
                comments={navComments}
                activeIndex={activeNavIndex}
                overlayZIndex={overlayZIndex}
                onNavigate={(comment) => scrollToComment(comment)}
            />,
            navHost,
        )
        : null;

    const tocPortal = navHost
        ? createPortal(
            <PdfTocPanel
                overlayZIndex={overlayZIndex}
                gotoPage={(page) => scrollToPage(page)}
                // Page elements may live in viewer shadow roots (querySelectorAll
                // doesn't pierce); count those too, taking the max to avoid double-counting.
                getPageCount={() => {
                    const root = containerRef.current;
                    if (!root) return 0;
                    let count = root.querySelectorAll('[data-page-number]').length;
                    for (const shadowRoot of collectShadowRoots(root)) {
                        count = Math.max(
                            count,
                            shadowRoot.querySelectorAll('[data-page-number]').length,
                        );
                    }
                    return count;
                }}
                getPageThumbnail={getPageThumbnail}
                renderPageThumbnail={renderPageThumbnail}
                getOutline={getPdfOutline}
                // Comments tab shares the nav rail's sorted list.
                comments={navComments}
                onJumpComment={(comment) => {
                    scrollToComment(comment);
                }}
                onExportComments={handleExportComments}
                exportingComments={exporting}
            />,
            navHost,
        )
        : null;

    // Radix Dialog portals to body itself; z-100002 outranks the editor
    // popover (100001) and the highlight layer.
    const quickAiDialog = quickAi ? (
        <Dialog open onOpenChange={(open) => { if (!open) handleCloseQuickAi(); }}>
            <DialogContent
                className="!max-w-2xl z-[100002] gap-3 p-5"
                overlayClassName="z-[100002]"
            >
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <Sparkles className="h-4 w-4 text-indigo-500" />
                        {quickAi.kind === 'translate' && quickAi.language
                            ? t('base:common.pdf_quick_translate', {
                                language: t(`language:${quickAi.language}`),
                                defaultValue: quickAi.kind,
                            })
                            : t(`base:common.pdf_quick_${quickAi.kind}`, quickAi.kind)}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                            · {t('base:common.pdf_comment_page', 'Page {{page}}', { page: quickAi.anchor.page })}
                        </span>
                    </DialogTitle>
                </DialogHeader>
                <div className="max-h-16 overflow-y-auto rounded-md bg-gray-100/80 px-2 py-1.5 text-xs leading-relaxed text-gray-600 dark:bg-secondary dark:text-muted-foreground">
                    {quickAi.anchor.quote}
                </div>
                <div className="max-h-[50vh] min-h-[100px] overflow-y-auto rounded-lg border border-gray-200/70 bg-gray-50/50 p-3 text-[13px] leading-relaxed [&_.markdown]:text-[13px] dark:border-gray-700/60 dark:bg-secondary/40">
                    {quickAi.content ? (
                        <MarkdownPlain>{quickAi.content}</MarkdownPlain>
                    ) : (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-indigo-400" />
                            {t('base:common.pdf_quick_running', '正在生成…')}
                        </div>
                    )}
                    {!quickAi.done && quickAi.content && (
                        <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-1 animate-pulse bg-indigo-400 align-middle" />
                    )}
                </div>
                {quickAi.errMsg && (
                    <p className="text-xs text-red-500">{t('base:common.pdf_quick_send_failed', '处理失败：{{msg}}', { msg: quickAi.errMsg })}</p>
                )}
                <DialogFooter>
                    {!quickAi.done && (
                        <Button type="button" variant="outline" size="sm" onClick={handleStopQuickAi}>
                            <StopCircle className="mr-1 h-3.5 w-3.5" />
                            {t('base:common.pdf_quick_stop', '停止生成')}
                        </Button>
                    )}
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveQuickAi}
                        disabled={!quickAi.done || !quickAi.content.trim()}
                    >
                        {t('base:common.pdf_quick_save', '保存为批注')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    ) : null;

    // In-place fullscreen render (see portalToBody): overlay and popover are
    // fixed viewport-positioned and the component lives inside the viewer
    // container (no transformed ancestor), so in-place equals portaling to body.
    const content = (
        <>
            {overlay}
            {hoverCard}
            {editorPopover}
            {navPortal}
            {tocPortal}
            {quickAiDialog}
        </>
    );
    if (!portalToBody || typeof document === 'undefined') return content;
    return createPortal(content, document.body);
}
