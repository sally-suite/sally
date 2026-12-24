import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileViewer, useFileViewer, type ViewerOptions } from '@file-viewer/react-full';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import PreviewFilumoChrome, { type FileViewerHeaderTools } from './preview-filumo-chrome';
import { ensureFileViewerAssetsBase } from './file-viewer-assets';
import { useElementFullscreen } from './use-element-fullscreen';
import PdfCommentsLayer from './pdf-comments-layer';
import { createPdfTocSource, type PdfTocSource } from './pdf-toc-source';
import type { PreviewToolbarAction } from './preview-toolbar-types';
import type { PreviewDocAnchor } from './types';
import PdfRegionCapture from 'chat-list/components/screen-shot/region-capture';

import './file-viewer-preview-panel.css';
import './preview-toolbar-chrome.css';

export interface FileViewerPreviewPanelProps {
    file?: File;
    /** Direct content URL; when set the viewer loads it itself (no File needed) */
    url?: string;
    fileName?: string;
    theme: 'light' | 'dark';
    locale: 'zh-CN' | 'en-US';
    toolbarActions: PreviewToolbarAction[];
    className?: string;
    imagePreviewHost?: boolean;
    /** Doc anchor (page / quote) to jump to on or after open. */
    anchor?: PreviewDocAnchor;
    /** Anchor request sequence: re-navigates even when the same anchor is clicked again. */
    anchorSeq?: number;
    /** Project-relative PDF path; when set, enables annotations (`comments/<path>.json`). */
    docCommentPath?: string;
}

function parseZoomPercent(zoom: { label?: string; scale?: number } | null | undefined): number {
    if (zoom?.label) {
        const n = parseInt(String(zoom.label).replace(/%/g, ''), 10);
        if (Number.isFinite(n)) return n;
    }
    if (typeof zoom?.scale === 'number' && Number.isFinite(zoom.scale)) {
        return Math.round(zoom.scale * 100);
    }
    return 100;
}

function FileViewerPreviewPanelInner({
    file,
    url,
    fileName,
    theme,
    locale,
    toolbarActions,
    className,
    imagePreviewHost,
    anchor,
    anchorSeq,
    docCommentPath,
}: FileViewerPreviewPanelProps) {
    const { t } = useTranslation(['base']);
    const title = fileName || file?.name || '';

    const {
        ref: hostRef,
        isFullscreen,
        enterFullscreen,
        exitFullscreen,
    } = useElementFullscreen<HTMLDivElement>();

    // Viewer body container: the annotation layer computes page coordinates from its DOM.
    const viewerBodyRef = useRef<HTMLDivElement>(null);
    const isPdfDoc = Boolean(docCommentPath && /\.pdf$/i.test(docCommentPath.split('?')[0]));
    const [showScreenshot, setShowScreenshot] = useState(false);

    useEffect(() => {
        ensureFileViewerAssetsBase();
    }, []);

    const viewerOptions: ViewerOptions = useMemo(
        () => ({
            theme,
            locale,
            toolbar: false,
            pdf: {
                toolbar: false,
                zoomToolbar: false,
                navigation: false,
                // Cookie session auth when the workspace URL has no ?token= (desk local / SSO).
                withCredentials: true,
            },
        }),
        [theme, locale],
    );

    const viewer = useFileViewer({
        ...(url ? { url } : { file }),
        filename: title,
        options: viewerOptions,
    });

    // PDF selection alignment fix: @file-viewer's global reset (.file-viewer-web-shell * { box-sizing:
    // border-box }) turns pdf.js's .page into border-box, while pdf.js force-writes .page width/height
    // to the full viewport via inline !important — the 9px page border eats the content box, squashing
    // the canvas (100%×100%) while textLayer still positions on full-page proportions, so text
    // selection drifts from the body progressively (up to ~17px at the right edge). Inject a
    // higher-priority rule into the viewer shadow DOM to restore pdf.js's expected content-box.
    useEffect(() => {
        if (!isPdfDoc) return;
        const container = viewerBodyRef.current;
        if (!container) return;
        let done = false;
        let raf = 0;
        const tryInject = () => {
            const root = container.querySelector('.sally-file-viewer-body')?.shadowRoot;
            if (!root) return false;
            if (!root.getElementById('sally-pdf-page-box-sizing')) {
                const style = document.createElement('style');
                style.id = 'sally-pdf-page-box-sizing';
                style.textContent = '.pdfViewer .page { box-sizing: content-box !important; }';
                root.append(style);
            }
            done = true;
            return true;
        };
        tryInject();
        // The viewer mounts async: retry via MutationObserver when the host is inserted,
        // with a rAF poll as fallback; stop as soon as either succeeds.
        const observer = new MutationObserver(() => {
            if (!done) tryInject();
        });
        observer.observe(container, { childList: true, subtree: true });
        let tries = 0;
        const tick = () => {
            if (done || ++tries > 300) return;
            if (!tryInject()) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => {
            observer.disconnect();
            cancelAnimationFrame(raf);
        };
    }, [isPdfDoc]);

    const availability = viewer.state.availability;
    const zoomPercent = parseZoomPercent(viewer.state.zoom ?? undefined);

    // Doc anchor navigation: `[p.12](paper.pdf#p=12)` jumps to page 12 after open; `#q=` then
    // searches and highlights the quote. Reruns on every new anchor (anchorSeq change), so
    // clicking another citation while the file is already open also jumps.
    const appliedAnchorRef = useRef('');
    useEffect(() => {
        if (!anchor || !viewer.state.ready) return;
        const requestKey = String(anchorSeq ?? 0);
        if (appliedAnchorRef.current === requestKey) return;
        appliedAnchorRef.current = requestKey;
        void (async () => {
            try {
                if (anchor.page) {
                    await viewer.handle.applyViewState({ page: anchor.page });
                }
                const quote = anchor.quote?.trim();
                if (quote) {
                    await viewer.handle.searchDocument(quote.slice(0, 160));
                }
            } catch (error) {
                console.warn('[file-preview] anchor navigation failed', error);
            }
        })();
    }, [anchor, anchorSeq, viewer.state.ready, viewer.handle]);

    const handleSearch = useCallback(() => {
        const query = window.prompt(t('base:common.search_document', 'Search in document'), '');
        if (query === null || !query.trim()) return;
        void viewer.handle.searchDocument(query.trim());
    }, [t, viewer.handle]);

    const fileViewerTools = useMemo((): FileViewerHeaderTools => {
        return {
            zoomPercent,
            canZoomIn: availability?.zoomIn,
            canZoomOut: availability?.zoomOut,
            canZoomReset: availability?.zoomReset,
            onZoomOut: () => {
                void viewer.handle.zoomOut();
            },
            onZoomIn: () => {
                void viewer.handle.zoomIn();
            },
            onZoomReset: () => {
                void viewer.handle.resetZoom();
            },
            canSearch: viewer.state.ready,
            onSearch: handleSearch,
            canPrint: availability?.print,
            onPrint: () => {
                void viewer.handle.printRenderedHtml();
            },
            canExportHtml: availability?.exportHtml,
            onExportHtml: () => {
                void viewer.handle.exportRenderedHtml();
            },
            canDownload: availability?.download,
            onDownload: () => {
                void viewer.handle.downloadOriginalFile();
            },
            canScreenshot: isPdfDoc,
            onScreenshot: () => {
                setShowScreenshot(true);
            },
        };
    }, [availability, handleSearch, isPdfDoc, viewer.handle, viewer.state.ready, zoomPercent]);

    const handleFullscreenToggle = useCallback(() => {
        if (isFullscreen) exitFullscreen();
        else enterFullscreen();
    }, [enterFullscreen, exitFullscreen, isFullscreen]);

    // When an annotated page isn't rendered yet (lazy loading), the layer asks the viewer to flip to it.
    const handleRequestPage = useCallback((page: number) => {
        void (async () => {
            try {
                await viewer.handle.applyViewState({ page });
            } catch (error) {
                console.warn('[file-preview] comment page navigation failed', error);
            }
        })();
    }, [viewer.handle]);

    // The viewer handle doesn't expose the bookmark outline; lazily create one shared pdfjs
    // source (singleton, opened on first call) that provides the chapter outline plus offscreen
    // thumbnails for unrendered pages.
    const tocSourceRef = useRef<PdfTocSource | null>(null);
    const getTocSource = useCallback((): PdfTocSource | null => {
        const source = url ?? file;
        if (!source) return null;
        tocSourceRef.current ??= createPdfTocSource(source);
        return tocSourceRef.current;
    }, [url, file]);
    const getPdfOutline = useCallback(
        () => getTocSource()?.getOutline() ?? Promise.resolve(null),
        [getTocSource],
    );
    const renderPageThumbnail = useCallback(
        (page: number) => getTocSource()?.renderPageThumbnail(page) ?? Promise.resolve(null),
        [getTocSource],
    );

    useEffect(() => {
        if (!isFullscreen) return;
        const id = requestAnimationFrame(() => hostRef.current?.focus({ preventScroll: true }));
        return () => cancelAnimationFrame(id);
    }, [isFullscreen, hostRef]);

    const panel = (
        <div
            ref={hostRef}
            tabIndex={-1}
            role={isFullscreen ? 'dialog' : undefined}
            aria-modal={isFullscreen || undefined}
            className={cn(
                'filumo-preview-host sally-file-viewer-host flex flex-col h-full min-h-0 outline-none',
                imagePreviewHost && 'sally-image-preview-host',
                className,
            )}
            data-preview-fullscreen={isFullscreen ? 'true' : 'false'}
            data-selection-toolbar=""
            onKeyDownCapture={(e) => {
                if (!isFullscreen) return;
                if (e.key === 'Escape' || e.code === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    exitFullscreen();
                }
            }}
        >
            <PreviewFilumoChrome
                fileName={title}
                toolbarActions={toolbarActions}
                fileViewerTools={fileViewerTools}
                isFullscreen={isFullscreen}
                onToggleFullscreen={handleFullscreenToggle}
                onExitFullscreen={exitFullscreen}
            />
            <div
                ref={viewerBodyRef}
                className="relative flex flex-1 min-h-0 flex-col"
                {...(isPdfDoc ? { 'data-pdf-annotation-host': '' } : {})}
            >
                <FileViewer
                    ref={viewer.ref}
                    {...viewer.props}
                    className="sally-file-viewer-body flex-1 min-h-0 w-full"
                />
                {isPdfDoc && docCommentPath && (
                    <PdfCommentsLayer
                        filePath={docCommentPath}
                        containerRef={viewerBodyRef}
                        anchor={anchor}
                        anchorSeq={anchorSeq}
                        onRequestPage={handleRequestPage}
                        // Fullscreen in-place rendering + unified z-30: the fullscreen panel (z-200)
                        // is its own stacking context, so a body-portaled highlight layer would need
                        // >200, and then the in-panel title toolbar (40) could never cover highlight
                        // blocks; rendering in place keeps everything compared locally in the panel.
                        overlayZIndex={30}
                        portalToBody={!isFullscreen}
                        getPdfOutline={getPdfOutline}
                        renderPageThumbnail={renderPageThumbnail}
                    />
                )}
            </div>
            {showScreenshot && (
                <PdfRegionCapture onClose={() => setShowScreenshot(false)} />
            )}
        </div>
    );

    if (isFullscreen && typeof document !== 'undefined') {
        return createPortal(panel, document.body);
    }

    return panel;
}

export default function FileViewerPreviewPanel(props: FileViewerPreviewPanelProps) {
    const sourceKey = props.url ?? `${props.file?.name}:${props.file?.size}:${props.file?.lastModified}`;
    return <FileViewerPreviewPanelInner key={sourceKey} {...props} />;
}
