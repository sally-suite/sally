import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MessageSquarePlus,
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
import { parseWorkspaceIframeOrigin } from 'chat-list/utils/html-workspace-bridge';
import { buildTransitFileUrl, fetchDesktopFileBlob, requestDirBundle, requestFileTransit } from 'chat-list/service/relay-scope';
import { applyAssetUrls, collectEscapedRefs, htmlDirOf, withPreviewBase } from './html-asset-base';
import { FilumoShellIcon } from './filumo-shell-icon';

export const HTML_PREVIEW_ZOOM_MIN = 50;
export const HTML_PREVIEW_ZOOM_MAX = 200;
export const HTML_PREVIEW_ZOOM_STEP = 10;

export interface HtmlWorkspacePreviewProps {
  projectId: number;
  filePath: string;
  /** Desk build only: enterprise source owning the project (routes the same-origin
   * remote preview proxy to the right server). Ignored in other builds. */
  sourceId?: string;
  /**
   * 电脑端（中继）项目的设备 ID：设置后 HTML 改由云中转取回并转为 blob URL，
   * 不再请求企业服的 /workspace（电脑端文件不在云服务器上，直连必然 404）。
   */
  deviceId?: string;
  /** When set, iframe loads via `/workspace/s/:token/...` (document share guest). */
  shareToken?: string;
  onShare?: () => void;
  onClose?: () => void;
  onOpenInEditor?: () => void;
  showShare?: boolean;
  showEdit?: boolean;
  /** Minimal toolbar (fullscreen, share, close). Off for public share landing. */
  showToolbar?: boolean;
  /** When false, share / edit / close / fullscreen live in an outer Filumo toolbar (desk / enter). */
  showActionButtons?: boolean;
  /** Element annotate mode (project author). Off for document-share guests. */
  enableAnnotate?: boolean;
  onFullscreenChange?: (active: boolean) => void;
  /** Controlled zoom (used when toolbar is on the outer Filumo header). */
  zoomPercent?: number;
  onZoomPercentChange?: (value: number) => void;
  /** Controlled annotate mode (outer header). */
  annotateEnabled?: boolean;
  onAnnotateEnabledChange?: (value: boolean) => void;
}

export type HtmlWorkspacePreviewHandle = {
  toggleFullscreen: () => Promise<void>;
};

const HtmlWorkspacePreview = forwardRef<HtmlWorkspacePreviewHandle, HtmlWorkspacePreviewProps>(function HtmlWorkspacePreview({
  projectId,
  filePath,
  sourceId,
  deviceId,
  shareToken,
  onShare,
  onClose,
  onOpenInEditor,
  showShare,
  showEdit,
  showToolbar = true,
  showActionButtons = true,
  enableAnnotate: enableAnnotateProp,
  onFullscreenChange,
  zoomPercent: zoomPercentProp,
  onZoomPercentChange,
  annotateEnabled: annotateEnabledProp,
  onAnnotateEnabledChange,
}, ref) {
  const { t } = useTranslation(['base']);
  const rootRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomPercentInternal, setZoomPercentInternal] = useState(100);
  const [annotateInternal, setAnnotateInternal] = useState(false);
  const zoomPercent = zoomPercentProp ?? zoomPercentInternal;
  const setZoomPercent = useCallback(
    (value: number | ((prev: number) => number)) => {
      const next = typeof value === 'function' ? value(zoomPercent) : value;
      if (onZoomPercentChange) onZoomPercentChange(next);
      else setZoomPercentInternal(next);
    },
    [onZoomPercentChange, zoomPercent],
  );
  const sameOriginDom = canAccessIframeDom();
  const usePostMessageBridge = !sameOriginDom;
  const enableAnnotate = (enableAnnotateProp ?? !shareToken) && (sameOriginDom || usePostMessageBridge);
  const annotateEnabled = annotateEnabledProp ?? annotateInternal;
  const setAnnotateEnabled = useCallback(
    (value: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof value === 'function' ? value(annotateEnabled) : value;
      if (onAnnotateEnabledChange) onAnnotateEnabledChange(next);
      else setAnnotateInternal(next);
    },
    [annotateEnabled, onAnnotateEnabledChange],
  );

  // 电脑端（中继）项目：企业服的 /workspace 上没有这台电脑的文件，且服务端把
  // text/html 强制为 attachment（防同源 XSS），不能直接当 iframe src。
  // 因此经云中转 HTTPS 取回字节，再转成同源 blob URL 交给 iframe 渲染。
  const [transitSrc, setTransitSrc] = useState<string | null>(null);
  const [transitError, setTransitError] = useState<string | null>(null);

  useEffect(() => {
    if (!deviceId) {
      setTransitSrc(null);
      setTransitError(null);
      return;
    }
    let cancelled = false;
    let objectUrl = '';
    setTransitSrc(null);
    setTransitError(null);
    void (async () => {
      try {
        const { blob } = await fetchDesktopFileBlob({ deviceId, id: projectId }, filePath);
        let html = await blob.text();
        // 整目录打包换 <base>：相对子资源（css/js/图片/字体，含外链 CSS 的 url()）
        // 交给浏览器按目录前缀解析，blob 文档没有 base 导致的渲染错乱由此解决。
        const dir = htmlDirOf(filePath);
        try {
          const bundle = await requestDirBundle({ deviceId, id: projectId }, dir);
          if (bundle.truncated) {
            console.warn('[relay] 目录打包触达预算上限，子资源可能不全:', bundle.dirPath);
          }
          // `<base>` 管不到的两类（根绝对 / 越出打包目录）逐个走单文件云中转
          const urls = new Map<string, string>();
          await Promise.all(collectEscapedRefs(html, dir).map(async (ref) => {
            try {
              const info = await requestFileTransit(deviceId, projectId, ref);
              urls.set(ref, buildTransitFileUrl(info.downloadPath, { disposition: 'inline' }));
            } catch {
              // 单个子资源取不到就保留原样，不连累整页渲染
            }
          }));
          html = withPreviewBase(applyAssetUrls(html, dir, (ref) => urls.get(ref)), bundle.baseHref);
        } catch (err) {
          console.warn('[relay] directory bundle failed, rendering without asset base:', err);
        }
        objectUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setTransitSrc(objectUrl);
      } catch (err) {
        if (!cancelled) setTransitError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [deviceId, projectId, filePath]);

  const src = deviceId
    ? transitSrc
    : shareToken
      ? buildWorkspaceShareFileUrl(shareToken, filePath)
      : buildWorkspaceFileUrl(projectId, filePath, { sourceId });
  const iframeOrigin = src ? parseWorkspaceIframeOrigin(src) : '';

  const toolbarVisible = showToolbar;

  const iconBtn =
    'p-1 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-primary dark:hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed';

  useEffect(() => {
    const onFullscreenChange = () => {
      const root = rootRef.current;
      setIsFullscreen(Boolean(root && document.fullscreenElement === root));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, onFullscreenChange]);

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

  useImperativeHandle(ref, () => ({ toggleFullscreen }), [toggleFullscreen]);

  return (
    <div
      ref={rootRef}
      className={cn(
        'flex flex-col h-full w-full min-h-0',
        'fullscreen:h-screen fullscreen:w-screen fullscreen:max-h-none fullscreen:bg-white dark:fullscreen:bg-background',
      )}
    >
      {toolbarVisible && (
        <div className="flex items-center gap-2 px-2 py-1.5 border-b border-gray-200 dark:border-border bg-gray-50/80 dark:bg-card/80 flex-shrink-0">
          <div className="flex items-center gap-0.5 flex-shrink-0 border-r border-gray-200 dark:border-border pr-2 mr-1">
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
              className="min-w-[40px] px-1 text-[11px] tabular-nums text-gray-500 dark:text-muted-foreground hover:text-primary dark:hover:text-primary select-none"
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
                  : 'text-gray-600 hover:bg-gray-200 dark:text-muted-foreground dark:hover:bg-accent',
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

          <span className="flex-1 min-w-0 text-[10px] text-gray-400 dark:text-muted-foreground truncate" title={filePath}>
            {enableAnnotate
              ? annotateEnabled
                ? t('base:common.html_annotate_on_hint', 'Click an element to comment')
                : t('base:common.html_annotate_off_hint', 'Page interaction enabled')
              : filePath.split('/').pop() || filePath}
          </span>
          {showActionButtons && (
          <div className="flex items-center gap-0.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="filumo-icon-button"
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
            >
              <FilumoShellIcon name={isFullscreen ? 'exitFullscreen' : 'fullscreen'} />
            </button>
            {showShare && onShare && (
              <button
                type="button"
                onClick={() => void onShare()}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-primary dark:hover:text-primary"
                title={t('base:common.share_html', 'Share')}
              >
                <Share2 className="h-4 w-4" />
              </button>
            )}
            {showEdit && onOpenInEditor && (
              <button
                type="button"
                onClick={onOpenInEditor}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-primary dark:hover:text-primary"
                title={t('base:common.open_in_onlyoffice', 'Edit in OnlyOffice')}
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground"
                title={t('base:common.close_preview', 'Close preview')}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          )}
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
          {src ? (
            <iframe
              ref={iframeRef}
              src={src}
              title={filePath}
              className="absolute inset-0 w-full h-full border-0 bg-white"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-gray-500 dark:text-muted-foreground">
              {transitError || t('base:common.loading', 'Loading…')}
            </div>
          )}
          {enableAnnotate && src && (
            <HtmlPreviewAnnotator
              iframeRef={iframeRef}
              projectId={projectId}
              filePath={filePath}
              sourceId={sourceId}
              enabled={annotateEnabled}
              crossOrigin={usePostMessageBridge}
              iframeOrigin={iframeOrigin}
              zoomPercent={zoomPercent}
            />
          )}
        </div>
      </div>
    </div>
  );
});

export default HtmlWorkspacePreview;
