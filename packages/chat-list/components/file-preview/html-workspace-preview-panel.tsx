import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import '@filumo/dom/styles.css';
import './html-workspace-preview-panel.css';
import './preview-toolbar-chrome.css';
import HtmlWorkspacePreview, {
  HTML_PREVIEW_ZOOM_MAX,
  HTML_PREVIEW_ZOOM_MIN,
  HTML_PREVIEW_ZOOM_STEP,
} from './html-workspace-preview';
import PreviewFilumoChrome from './preview-filumo-chrome';
import { useElementFullscreen } from './use-element-fullscreen';
import type { PreviewToolbarAction } from './preview-toolbar-types';
import { canAccessIframeDom } from 'chat-list/utils/workspace-file-url';

export interface HtmlWorkspacePreviewPanelProps {
  projectId: number;
  filePath: string;
  /** Desk build only: enterprise source owning the project. Ignored elsewhere. */
  sourceId?: string;
  /** 电脑端（中继）项目：HTML 经云中转取回，不走企业服 /workspace */
  deviceId?: string;
  fileName?: string;
  toolbarActions?: PreviewToolbarAction[];
  theme?: 'light' | 'dark';
  enableAnnotate?: boolean;
}

/** Desk / enter: Filumo toolbar + workspace HTML preview. */
export default function HtmlWorkspacePreviewPanel({
  projectId,
  filePath,
  sourceId,
  deviceId,
  fileName,
  toolbarActions = [],
  theme = 'light',
  enableAnnotate: enableAnnotateProp,
}: HtmlWorkspacePreviewPanelProps) {
  const {
    ref: hostRef,
    isFullscreen,
    enterFullscreen,
    exitFullscreen,
  } = useElementFullscreen<HTMLDivElement>();
  const [zoomPercent, setZoomPercent] = useState(100);
  const [annotateEnabled, setAnnotateEnabled] = useState(false);

  const title = fileName || filePath.split('/').pop() || filePath;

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

  const sameOriginDom = canAccessIframeDom();
  const enableAnnotateUi = Boolean(enableAnnotateProp) && sameOriginDom;

  const htmlTools = useMemo(
    () => ({
      enableAnnotate: enableAnnotateUi,
      annotateEnabled,
      onToggleAnnotate: () => setAnnotateEnabled((v) => !v),
      zoomPercent,
      zoomMin: HTML_PREVIEW_ZOOM_MIN,
      zoomMax: HTML_PREVIEW_ZOOM_MAX,
      onZoomOut: zoomOut,
      onZoomIn: zoomIn,
      onZoomReset: resetZoom,
    }),
    [annotateEnabled, enableAnnotateUi, resetZoom, zoomIn, zoomOut, zoomPercent],
  );

  const handleFullscreenToggle = useCallback(() => {
    if (isFullscreen) exitFullscreen();
    else enterFullscreen();
  }, [enterFullscreen, exitFullscreen, isFullscreen]);

  const setHostRef = useCallback(
    (node: HTMLDivElement | null) => {
      hostRef.current = node;
    },
    [hostRef],
  );

  useEffect(() => {
    if (!isFullscreen) return;
    const id = requestAnimationFrame(() => hostRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [isFullscreen, hostRef]);

  const panel = (
    <div
      ref={setHostRef}
      tabIndex={-1}
      role={isFullscreen ? 'dialog' : undefined}
      aria-modal={isFullscreen || undefined}
      className="filumo-viewer filumo-preview-host flex flex-col h-full min-h-0 !h-full !min-h-0 !border-0 !rounded-none outline-none"
      data-theme={theme}
      data-state="ready"
      data-preview-fullscreen={isFullscreen ? 'true' : 'false'}
      onKeyDownCapture={(e) => {
        if (!isFullscreen) return;
        if (e.key === 'Escape' || e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          exitFullscreen();
        }
      }}
    >
      <div className="filumo-viewer-body sally-html-preview-body flex flex-1 flex-col min-h-0 overflow-hidden order-2">
        <div className="filumo-viewport flex-1 min-h-0 flex flex-col">
          <HtmlWorkspacePreview
            projectId={projectId}
            filePath={filePath}
            sourceId={sourceId}
            deviceId={deviceId}
            enableAnnotate={enableAnnotateProp}
            showToolbar={false}
            showActionButtons={false}
            zoomPercent={zoomPercent}
            onZoomPercentChange={setZoomPercent}
            annotateEnabled={annotateEnabled}
            onAnnotateEnabledChange={setAnnotateEnabled}
          />
        </div>
      </div>
      <PreviewFilumoChrome
        fileName={title}
        toolbarActions={toolbarActions}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleFullscreenToggle}
        onExitFullscreen={exitFullscreen}
        htmlTools={htmlTools}
      />
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(panel, document.body);
  }

  return panel;
}