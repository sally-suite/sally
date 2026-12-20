import React, { useEffect, useRef } from 'react';
import { Download, FileOutput, MessageSquarePlus, MousePointer2, Printer, Search, Camera } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PreviewToolbarAction } from './preview-toolbar-types';
import { cn } from 'chat-list/lib/utils';
import { FilumoShellIcon } from './filumo-shell-icon';

const NO_DRAG_STYLE = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

export interface HtmlPreviewHeaderTools {
  enableAnnotate?: boolean;
  annotateEnabled?: boolean;
  onToggleAnnotate?: () => void;
  zoomPercent?: number;
  zoomMin?: number;
  zoomMax?: number;
  onZoomOut?: () => void;
  onZoomIn?: () => void;
  onZoomReset?: () => void;
}

export interface FileViewerHeaderTools {
  zoomPercent: number;
  zoomMin?: number;
  zoomMax?: number;
  canZoomIn?: boolean;
  canZoomOut?: boolean;
  canZoomReset?: boolean;
  onZoomOut?: () => void;
  onZoomIn?: () => void;
  onZoomReset?: () => void;
  canSearch?: boolean;
  onSearch?: () => void;
  canPrint?: boolean;
  onPrint?: () => void;
  canExportHtml?: boolean;
  onExportHtml?: () => void;
  canDownload?: boolean;
  onDownload?: () => void;
  canScreenshot?: boolean;
  onScreenshot?: () => void;
}

function FilumoSallyActionButton({ action }: { action: PreviewToolbarAction }) {
    const iconRef = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        const host = iconRef.current;
        if (!host || !action.icon) return undefined;
        const mounted = action.icon.mount(host);
        return () => mounted.dispose();
    }, [action]);

    if (action.kind !== 'action') return null;

    return (
        <button
            type="button"
            className="filumo-icon-button"
            style={NO_DRAG_STYLE}
            title={action.label}
            aria-label={action.label}
            onClick={() => action.run()}
            data-filumo-action={action.id}
        >
            <span ref={iconRef} className="filumo-custom-icon" />
        </button>
    );
}

export interface PreviewFilumoChromeProps {
    fileName?: string;
    toolbarActions?: PreviewToolbarAction[];
    isFullscreen?: boolean;
    onToggleFullscreen?: () => void;
    onExitFullscreen?: () => void;
    htmlTools?: HtmlPreviewHeaderTools;
    fileViewerTools?: FileViewerHeaderTools;
}

/** Filumo-aligned top bar for previews that do not use DocumentViewer (e.g. workspace HTML). */
export default function PreviewFilumoChrome({
    fileName,
    toolbarActions = [],
    isFullscreen = false,
    onToggleFullscreen,
    onExitFullscreen,
    htmlTools,
    fileViewerTools,
}: PreviewFilumoChromeProps) {
    const { t } = useTranslation(['base']);
    const sorted = [...toolbarActions].sort(
        (a, b) => (a.toolbar?.order ?? 0) - (b.toolbar?.order ?? 0),
    );
    const htmlZoomPercent = htmlTools?.zoomPercent ?? 100;
    const htmlZoomMin = htmlTools?.zoomMin ?? 50;
    const htmlZoomMax = htmlTools?.zoomMax ?? 200;
    const fv = fileViewerTools;
    const fvZoomPercent = fv?.zoomPercent ?? 100;
    const fvZoomMin = fv?.zoomMin ?? 25;
    const fvZoomMax = fv?.zoomMax ?? 400;

    return (
        <div
            className="filumo-toolbar sally-html-preview-toolbar flex-shrink-0 order-first"
            style={NO_DRAG_STYLE}
            role="toolbar"
        >
            <div className="filumo-file-title flex items-center gap-1.5 min-w-0 flex-1 pointer-events-none">
                <span className="filumo-title truncate text-gray-700 dark:text-foreground" title={fileName}>
                    {fileName || ''}
                </span>
            </div>
            {htmlTools?.onZoomOut && htmlTools.onZoomIn && (
                <div className="sally-html-zoom-group inline-flex items-center gap-1 flex-shrink-0">
                    <button
                        type="button"
                        className="filumo-icon-button"
                        style={NO_DRAG_STYLE}
                        title={t('base:common.zoom_out', 'Zoom out')}
                        aria-label={t('base:common.zoom_out', 'Zoom out')}
                        disabled={htmlZoomPercent <= htmlZoomMin}
                        onClick={() => htmlTools.onZoomOut?.()}
                    >
                        <FilumoShellIcon name="zoomOut" />
                    </button>
                    <button
                        type="button"
                        className="filumo-icon-button"
                        style={NO_DRAG_STYLE}
                        title={t('base:common.zoom_in', 'Zoom in')}
                        aria-label={t('base:common.zoom_in', 'Zoom in')}
                        disabled={htmlZoomPercent >= htmlZoomMax}
                        onClick={() => htmlTools.onZoomIn?.()}
                    >
                        <FilumoShellIcon name="zoomIn" />
                    </button>
                    <button
                        type="button"
                        className="filumo-zoom-field text-[12px] tabular-nums min-w-[52px] justify-center"
                        style={NO_DRAG_STYLE}
                        title={t('base:common.zoom_reset', 'Reset zoom to 100%')}
                        onClick={() => htmlTools.onZoomReset?.()}
                    >
                        <span className="filumo-zoom-input">{htmlZoomPercent}</span>
                        <span>%</span>
                    </button>
                </div>
            )}
            {fv?.onZoomOut && fv.onZoomIn && (
                <div className="sally-html-zoom-group inline-flex items-center gap-1 flex-shrink-0">
                    <button
                        type="button"
                        className="filumo-icon-button"
                        style={NO_DRAG_STYLE}
                        title={t('base:common.zoom_out', 'Zoom out')}
                        aria-label={t('base:common.zoom_out', 'Zoom out')}
                        disabled={fv.canZoomOut === false || fvZoomPercent <= fvZoomMin}
                        onClick={() => fv.onZoomOut?.()}
                    >
                        <FilumoShellIcon name="zoomOut" />
                    </button>
                    <button
                        type="button"
                        className="filumo-icon-button"
                        style={NO_DRAG_STYLE}
                        title={t('base:common.zoom_in', 'Zoom in')}
                        aria-label={t('base:common.zoom_in', 'Zoom in')}
                        disabled={fv.canZoomIn === false || fvZoomPercent >= fvZoomMax}
                        onClick={() => fv.onZoomIn?.()}
                    >
                        <FilumoShellIcon name="zoomIn" />
                    </button>
                    <button
                        type="button"
                        className="filumo-zoom-field text-[12px] tabular-nums min-w-[52px] justify-center"
                        style={NO_DRAG_STYLE}
                        title={t('base:common.zoom_reset', 'Reset zoom to 100%')}
                        disabled={fv.canZoomReset === false}
                        onClick={() => fv.onZoomReset?.()}
                    >
                        <span className="filumo-zoom-input">{fvZoomPercent}</span>
                        <span>%</span>
                    </button>
                </div>
            )}
            {fv?.onSearch && (
                <button
                    type="button"
                    className="filumo-icon-button"
                    style={NO_DRAG_STYLE}
                    title={t('base:common.search', 'Search')}
                    aria-label={t('base:common.search', 'Search')}
                    disabled={fv.canSearch === false}
                    onClick={() => fv.onSearch?.()}
                    data-filumo-action="sally-fv-search"
                >
                    <span className="filumo-custom-icon inline-flex items-center justify-center">
                        <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </span>
                </button>
            )}
            {fv?.onPrint && (
                <button
                    type="button"
                    className="filumo-icon-button"
                    style={NO_DRAG_STYLE}
                    title={t('base:common.print', 'Print')}
                    aria-label={t('base:common.print', 'Print')}
                    disabled={fv.canPrint === false}
                    onClick={() => fv.onPrint?.()}
                    data-filumo-action="sally-fv-print"
                >
                    <span className="filumo-custom-icon inline-flex items-center justify-center">
                        <Printer className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </span>
                </button>
            )}
            {fv?.onExportHtml && (
                <button
                    type="button"
                    className="filumo-icon-button"
                    style={NO_DRAG_STYLE}
                    title={t('base:common.export_html', 'Export HTML')}
                    aria-label={t('base:common.export_html', 'Export HTML')}
                    disabled={fv.canExportHtml === false}
                    onClick={() => fv.onExportHtml?.()}
                    data-filumo-action="sally-fv-export"
                >
                    <span className="filumo-custom-icon inline-flex items-center justify-center">
                        <FileOutput className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </span>
                </button>
            )}
            {fv?.onDownload && (
                <button
                    type="button"
                    className="filumo-icon-button"
                    style={NO_DRAG_STYLE}
                    title={t('base:common.download', 'Download')}
                    aria-label={t('base:common.download', 'Download')}
                    disabled={fv.canDownload === false}
                    onClick={() => fv.onDownload?.()}
                    data-filumo-action="sally-fv-download"
                >
                    <span className="filumo-custom-icon inline-flex items-center justify-center">
                        <Download className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </span>
                </button>
            )}
            {fv?.onScreenshot && (
                <button
                    type="button"
                    className="filumo-icon-button"
                    style={NO_DRAG_STYLE}
                    title={t('base:common.pdf_screenshot', '框选截图')}
                    aria-label={t('base:common.pdf_screenshot', '框选截图')}
                    disabled={fv.canScreenshot === false}
                    onClick={() => fv.onScreenshot?.()}
                    data-filumo-action="sally-fv-screenshot"
                >
                    <span className="filumo-custom-icon inline-flex items-center justify-center">
                        <Camera className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </span>
                </button>
            )}
            {htmlTools?.enableAnnotate && htmlTools.onToggleAnnotate && (
                <button
                    type="button"
                    className={cn('filumo-icon-button', htmlTools.annotateEnabled && 'aria-pressed-style')}
                    style={{
                        WebkitAppRegion: 'no-drag',
                        ...(htmlTools.annotateEnabled
                            ? {
                                  color: 'var(--filumo-primary)',
                                  borderColor: 'var(--filumo-primary)',
                                  background: 'var(--filumo-hover)',
                              }
                            : {}),
                    }}
                    aria-pressed={htmlTools.annotateEnabled}
                    title={t(
                        'base:common.html_annotate_toggle',
                        'Hover to highlight elements; click to comment and add to chat context',
                    )}
                    aria-label={t('base:common.html_annotate', 'Annotate')}
                    onClick={() => htmlTools.onToggleAnnotate?.()}
                    data-filumo-action="sally-html-annotate"
                >
                    <span className="filumo-custom-icon inline-flex items-center justify-center">
                        {htmlTools.annotateEnabled ? (
                            <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.8} />
                        ) : (
                            <MousePointer2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                        )}
                    </span>
                </button>
            )}
            {onToggleFullscreen && (
                <button
                    type="button"
                    className="filumo-icon-button"
                    style={NO_DRAG_STYLE}
                    title={
                        isFullscreen
                            ? t('base:common.exit_fullscreen', 'Exit fullscreen')
                            : t('base:common.fullscreen', 'Fullscreen')
                    }
                    aria-label={
                        isFullscreen
                            ? t('base:common.exit_fullscreen', 'Exit fullscreen')
                            : t('base:common.fullscreen', 'Fullscreen')
                    }
                    onMouseDown={(e) => {
                        if (!isFullscreen) return;
                        e.preventDefault();
                        e.stopPropagation();
                        (onExitFullscreen ?? onToggleFullscreen)();
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        if (isFullscreen) (onExitFullscreen ?? onToggleFullscreen)();
                        else onToggleFullscreen();
                    }}
                    data-filumo-action="toolbar-fullscreen"
                >
                    <FilumoShellIcon name={isFullscreen ? 'exitFullscreen' : 'fullscreen'} />
                </button>
            )}
            {sorted.map((action) => (
                <FilumoSallyActionButton key={action.id} action={action} />
            ))}
        </div>
    );
}
