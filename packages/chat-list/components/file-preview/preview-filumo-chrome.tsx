import React, { useEffect, useRef } from 'react';
import { MessageSquarePlus, MousePointer2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ToolbarAction } from '@filumo/react';
import { cn } from 'chat-list/lib/utils';
import { FilumoShellIcon } from './filumo-shell-icon';

/** Electron 标题栏 drag 区域会吞掉未标 no-drag 的控件 */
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

function FilumoSallyActionButton({ action }: { action: ToolbarAction }) {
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
    toolbarActions?: ToolbarAction[];
    isFullscreen?: boolean;
    onToggleFullscreen?: () => void;
    /** 退出全屏（与 toggle 分离，避免 stuck 态点不动） */
    onExitFullscreen?: () => void;
    htmlTools?: HtmlPreviewHeaderTools;
}

/** Filumo-aligned top bar for previews that do not use DocumentViewer (e.g. workspace HTML). */
export default function PreviewFilumoChrome({
    fileName,
    toolbarActions = [],
    isFullscreen = false,
    onToggleFullscreen,
    onExitFullscreen,
    htmlTools,
}: PreviewFilumoChromeProps) {
    const { t } = useTranslation(['base']);
    const sorted = [...toolbarActions].sort(
        (a, b) => (a.toolbar?.order ?? 0) - (b.toolbar?.order ?? 0),
    );
    const zoomPercent = htmlTools?.zoomPercent ?? 100;
    const zoomMin = htmlTools?.zoomMin ?? 50;
    const zoomMax = htmlTools?.zoomMax ?? 200;

    return (
        <div
            className="filumo-toolbar sally-html-preview-toolbar flex-shrink-0 order-first"
            style={NO_DRAG_STYLE}
            role="toolbar"
        >
            <div className="filumo-file-title flex items-center gap-1.5 min-w-0 flex-1 pointer-events-none">
                <span className="filumo-title truncate text-gray-700 dark:text-slate-200" title={fileName}>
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
                        disabled={zoomPercent <= zoomMin}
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
                        disabled={zoomPercent >= zoomMax}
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
                        <span className="filumo-zoom-input">{zoomPercent}</span>
                        <span>%</span>
                    </button>
                </div>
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