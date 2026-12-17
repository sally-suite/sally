import React, { useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { FileViewer, useFileViewer, type ViewerOptions } from '@file-viewer/react-full';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import PreviewFilumoChrome, { type FileViewerHeaderTools } from './preview-filumo-chrome';
import { ensureFileViewerAssetsBase } from './file-viewer-assets';
import { useElementFullscreen } from './use-element-fullscreen';
import type { PreviewToolbarAction } from './preview-toolbar-types';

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
}: FileViewerPreviewPanelProps) {
    const { t } = useTranslation(['base']);
    const title = fileName || file?.name || '';

    const {
        ref: hostRef,
        isFullscreen,
        enterFullscreen,
        exitFullscreen,
    } = useElementFullscreen<HTMLDivElement>();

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

    const availability = viewer.state.availability;
    const zoomPercent = parseZoomPercent(viewer.state.zoom ?? undefined);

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
        };
    }, [availability, handleSearch, viewer.handle, viewer.state.ready, zoomPercent]);

    const handleFullscreenToggle = useCallback(() => {
        if (isFullscreen) exitFullscreen();
        else enterFullscreen();
    }, [enterFullscreen, exitFullscreen, isFullscreen]);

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
            <FileViewer
                ref={viewer.ref}
                {...viewer.props}
                className="sally-file-viewer-body flex-1 min-h-0 w-full"
            />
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
