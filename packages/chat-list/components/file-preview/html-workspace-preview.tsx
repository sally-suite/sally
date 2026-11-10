import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  MousePointer2,
  Pencil,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import HtmlPreviewAnnotator from './html-preview-annotator';
import { cn } from 'chat-list/lib/utils';
import {
  buildWorkspaceFileUrl,
  buildWorkspaceShareFileUrl,
  canAccessIframeDom,
} from 'chat-list/utils/workspace-file-url';

const HTML_PREVIEW_ZOOM_MIN = 50;
const HTML_PREVIEW_ZOOM_MAX = 200;
const HTML_PREVIEW_ZOOM_STEP = 10;

export interface HtmlWorkspacePreviewProps {
  projectId: number;
  filePath: string;
  /** When set, iframe loads via `/workspace/s/:token/...` (document share guest). */
  shareToken?: string;
  onShare?: () => void;
  onClose?: () => void;
  onOpenInEditor?: () => void;
  showShare?: boolean;
  showEdit?: boolean;
  /** Minimal toolbar (fullscreen, share, close). Off for public share landing. */
  showToolbar?: boolean;
  /** Element annotate mode (project author). Off for document-share guests. */
  enableAnnotate?: boolean;
}

export default function HtmlWorkspacePreview({
  projectId,
  filePath,
  shareToken,
  onShare,
  onClose,
  onOpenInEditor,
  showShare,
  showEdit,
  showToolbar = true,
  enableAnnotate: enableAnnotateProp,
}: HtmlWorkspacePreviewProps) {
  const { t } = useTranslation(['base']);
  const rootRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  // Element annotation needs same-origin iframe DOM access; remote
  // (cross-origin) workspace iframes can't be inspected from the window.
  const annotateSupported = canAccessIframeDom();
  const enableAnnotate = (enableAnnotateProp ?? !shareToken) && annotateSupported;
  const [annotateEnabled, setAnnotateEnabled] = useState(false);

  const src = shareToken
    ? buildWorkspaceShareFileUrl(shareToken, filePath)
    : buildWorkspaceFileUrl(projectId, filePath);

  const toolbarVisible =
    showToolbar && (enableAnnotate || showShare || showEdit || onClose);

  const iconBtn =
    'p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-primary dark:hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed';

  useEffect(() => {
    const onFullscreenChange = () => {
      const root = rootRef.current;
      setIsFullscreen(Boolean(root && document.fullscreenElement === root));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const clampZoom = useCallback(
    (value: number) =>
      Math.round(Math.max(HTML_PREVIEW_ZOOM_MIN, Math.min(HTML_PREVIEW_ZOOM_MAX, value))),
    [],
  );

  const zoomIn = useCallback(() => {
    setZoomPercent((z) => clampZoom(z + HTML_PREVIEW_ZOOM_STEP));
  }, [clampZoom]);

  const zoomOut = useCallback(() => {
    setZoomPercent((z) => clampZoom(z - HTML_PREVIEW_ZOOM_STEP));
  }, [clampZoom]);

  const resetZoom = useCallback(() => {
    setZoomPercent(100);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // macOS trackpad pinch-to-zoom sends wheel + ctrlKey
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoomPercent((z) => clampZoom(z - e.deltaY * 0.35));
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [clampZoom]);

  const toggleFullscreen = useCallback(async () => {
    const root = rootRef.current;
    if (!root) return;
    try {
      if (document.fullscreenElement === root) {
        await document.exitFullscreen();
      } else {
        await root.requestFullscreen();
      }
    } catch {
      // User gesture denied or unsupported — ignore
    }
  }, []);

  return (
    <div
      ref={rootRef}
      className={cn(
        'flex flex-col h-full w-full min-h-0',
        'fullscreen:h-screen fullscreen:w-screen fullscreen:max-h-none fullscreen:bg-white dark:fullscreen:bg-slate-950',
      )}
    >
      {toolbarVisible && (
        <div className="flex items-center gap-2 px-2 py-1.5 border-b border-gray-200 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/80 flex-shrink-0">
          <div className="flex items-center gap-0.5 flex-shrink-0 border-r border-gray-200 dark:border-slate-700 pr-2 mr-1">
            <button
              type="button"
              onClick={zoomOut}
              disabled={zoomPercent <= HTML_PREVIEW_ZOOM_MIN}
              className={iconBtn}
              title={t('base:common.zoom_out', 'Zoom out')}
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={zoomIn}
              disabled={zoomPercent >= HTML_PREVIEW_ZOOM_MAX}
              className={iconBtn}
              title={t('base:common.zoom_in', 'Zoom in')}
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={resetZoom}
              className="min-w-[40px] px-1 text-[11px] tabular-nums text-gray-500 dark:text-slate-400 hover:text-primary dark:hover:text-primary select-none"
              title={t('base:common.zoom_reset', 'Reset zoom to 100%')}
            >
              {zoomPercent}%
            </button>
          </div>
          {enableAnnotate && (
            <button
              type="button"
              onClick={() => setAnnotateEnabled((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors flex-shrink-0',
                annotateEnabled
                  ? 'bg-primary/15 text-primary dark:text-cyan-400'
                  : 'text-gray-600 hover:bg-gray-200 dark:text-slate-400 dark:hover:bg-slate-800',
              )}
              title={t(
                'base:common.html_annotate_toggle',
                'Hover to highlight elements; click to comment and add to chat context',
              )}
            >
              {annotateEnabled ? (
                <MessageSquarePlus className="h-3.5 w-3.5" />
              ) : (
                <MousePointer2 className="h-3.5 w-3.5" />
              )}
              {t('base:common.html_annotate', 'Annotate')}
            </button>
          )}

          <span className="flex-1 min-w-0 text-[10px] text-gray-400 dark:text-slate-500 truncate" title={filePath}>
            {enableAnnotate
              ? annotateEnabled
                ? t('base:common.html_annotate_on_hint', 'Click an element to comment')
                : t('base:common.html_annotate_off_hint', 'Page interaction enabled')
              : filePath.split('/').pop() || filePath}
          </span>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-primary dark:hover:text-primary"
              title={
                isFullscreen
                  ? t('base:common.exit_fullscreen', 'Exit fullscreen')
                  : t('base:common.fullscreen', 'Fullscreen')
              }
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
            {showShare && onShare && (
              <button
                type="button"
                onClick={() => void onShare()}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-primary dark:hover:text-primary"
                title={t('base:common.share_html', 'Share')}
              >
                <Share2 className="h-4 w-4" />
              </button>
            )}
            {showEdit && onOpenInEditor && (
              <button
                type="button"
                onClick={onOpenInEditor}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-primary dark:hover:text-primary"
                title={t('base:common.open_in_onlyoffice', 'Edit in OnlyOffice')}
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
                title={t('base:common.close_preview', 'Close preview')}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      <div
        ref={viewportRef}
        className="relative flex-1 min-h-0 overflow-auto"
        title={t('base:common.html_pinch_zoom_hint', 'Pinch on trackpad or Ctrl+scroll to zoom')}
      >
        <div
          className="relative w-full h-full min-h-full"
          style={{ zoom: zoomPercent / 100 }}
        >
          <iframe
            ref={iframeRef}
            src={src}
            title={filePath}
            className="absolute inset-0 w-full h-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          />
          {enableAnnotate && (
            <HtmlPreviewAnnotator
              iframeRef={iframeRef}
              projectId={projectId}
              filePath={filePath}
              enabled={annotateEnabled}
            />
          )}
        </div>
      </div>
    </div>
  );
}
