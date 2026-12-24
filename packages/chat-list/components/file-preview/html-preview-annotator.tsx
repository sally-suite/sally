import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { Button } from 'chat-list/components/ui/button';
import { Textarea } from 'chat-list/components/ui/textarea';
import {
  elementPreview,
  elementRectInTopViewport,
  getCssSelector,
  iframeViewportPointToTopDocument,
  pickInspectableElement,
  type ViewportRect,
} from 'chat-list/utils/html-element-selector';
import { buildWorkspaceFileUrl } from 'chat-list/utils/workspace-file-url';
import {
  postMessageToWorkspaceIframe,
  parentPointToIframeLocal,
  iframeLocalRectToParent,
  type HtmlWorkspaceElementPayload,
} from 'chat-list/utils/html-workspace-bridge';

export type HighlightRect = ViewportRect;

type PendingTarget = {
  element: Element;
  selector: string;
  tagName: string;
  textPreview: string;
  outerHtmlSnippet: string;
  clientX: number;
  clientY: number;
};

export interface HtmlPreviewAnnotatorProps {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  projectId: number;
  filePath: string;
  /** Desk build only: enterprise source owning the project (URL building). */
  sourceId?: string;
  /** Default on — user can toggle off in parent toolbar. */
  enabled: boolean;
  /** Desk hybrid: enterprise workspace iframe is cross-origin → postMessage bridge. */
  crossOrigin?: boolean;
  iframeOrigin?: string;
  zoomPercent?: number;
}

export default function HtmlPreviewAnnotator({
  iframeRef,
  projectId,
  filePath,
  sourceId,
  enabled,
  crossOrigin = false,
  iframeOrigin = '',
  zoomPercent = 100,
}: HtmlPreviewAnnotatorProps) {
  const { t } = useTranslation(['base']);
  const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
  const [hoverRect, setHoverRect] = useState<HighlightRect | null>(null);
  const [pending, setPending] = useState<PendingTarget | null>(null);
  const [comment, setComment] = useState('');
  const rafRef = useRef<number | null>(null);
  const lastIframePointRef = useRef<{ x: number; y: number } | null>(null);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  const updateHoverInIframe = useCallback(
    (localX: number, localY: number) => {
      const iframe = iframeRef.current;
      const doc = iframe?.contentDocument;
      if (!iframe || !doc) {
        setHoverRect(null);
        return;
      }
      const el = pickInspectableElement(doc, localX, localY);
      if (!el) {
        setHoverRect(null);
        return;
      }
      setHoverRect(elementRectInTopViewport(el, iframe));
    },
    [iframeRef],
  );

  const openAnnotationInIframe = useCallback(
    (localX: number, localY: number) => {
      const iframe = iframeRef.current;
      const doc = iframe?.contentDocument;
      if (!iframe || !doc) return;
      const el = pickInspectableElement(doc, localX, localY);
      if (!el) return;
      const parent = iframeViewportPointToTopDocument(iframe, localX, localY);
      const selector = getCssSelector(el, doc);
      const preview = elementPreview(el);
      setPending({
        element: el,
        selector,
        ...preview,
        clientX: parent.x,
        clientY: parent.y,
      });
      setHoverRect(elementRectInTopViewport(el, iframe));
    },
    [iframeRef],
  );

  const queryElementAt = useCallback(
    async (clientX: number, clientY: number): Promise<{
      payload: HtmlWorkspaceElementPayload | null;
      parentX: number;
      parentY: number;
    } | null> => {
      const iframe = iframeRef.current;
      if (!iframe || !iframeOrigin) return null;
      const local = parentPointToIframeLocal(iframe, clientX, clientY, zoomPercent);
      try {
        const payload = await postMessageToWorkspaceIframe<HtmlWorkspaceElementPayload | null>(
          iframe,
          iframeOrigin,
          'elementAt',
          { x: local.x, y: local.y },
        );
        if (!payload) return { payload: null, parentX: clientX, parentY: clientY };
        const mapped = iframeLocalRectToParent(iframe, payload.rect, zoomPercent);
        return {
          payload,
          parentX: mapped.left + mapped.width / 2,
          parentY: mapped.top + mapped.height / 2,
        };
      } catch {
        return null;
      }
    },
    [iframeRef, iframeOrigin, zoomPercent],
  );

  useEffect(() => {
    if (!enabled) {
      lastIframePointRef.current = null;
      if (!pendingRef.current) setHoverRect(null);
      return;
    }

    const iframe = iframeRef.current;
    if (!iframe) return;

    if (crossOrigin) {
      const host = iframe.parentElement;
      if (!host) return;
      const overlay = document.createElement('div');
      overlay.setAttribute('data-sally-html-bridge-overlay', '1');
      overlay.style.cssText = 'position:absolute;inset:0;z-index:2;cursor:crosshair;background:transparent;';

      const onMove = (e: MouseEvent) => {
        if (pendingRef.current) return;
        if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
        lastIframePointRef.current = { x: e.clientX, y: e.clientY };
        rafRef.current = requestAnimationFrame(async () => {
          rafRef.current = null;
          const hit = await queryElementAt(e.clientX, e.clientY);
          if (!hit?.payload) {
            setHoverRect(null);
            return;
          }
          const mapped = iframeLocalRectToParent(iframe, hit.payload.rect, zoomPercent);
          setHoverRect(mapped);
        });
      };

      const onClick = async (e: MouseEvent) => {
        if (pendingRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        const hit = await queryElementAt(e.clientX, e.clientY);
        if (!hit?.payload) return;
        const p = hit.payload;
        setPending({
          element: document.body,
          selector: p.selector,
          tagName: p.tagName,
          textPreview: p.textPreview,
          outerHtmlSnippet: p.outerHtmlSnippet,
          clientX: hit.parentX,
          clientY: hit.parentY,
        });
        setHoverRect(iframeLocalRectToParent(iframe, p.rect, zoomPercent));
      };

      overlay.addEventListener('mousemove', onMove);
      overlay.addEventListener('click', onClick);
      host.appendChild(overlay);

      return () => {
        overlay.removeEventListener('mousemove', onMove);
        overlay.removeEventListener('click', onClick);
        overlay.remove();
      };
    }

    let detachDoc: (() => void) | undefined;

    const attach = () => {
      detachDoc?.();
      detachDoc = undefined;
      const doc = iframe.contentDocument;
      if (!doc) return;

      const onMove = (e: MouseEvent) => {
        if (pendingRef.current) return;
        if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
        lastIframePointRef.current = { x: e.clientX, y: e.clientY };
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          updateHoverInIframe(e.clientX, e.clientY);
        });
      };

      const onLeave = () => {
        lastIframePointRef.current = null;
        if (!pendingRef.current) setHoverRect(null);
      };

      const onClick = (e: MouseEvent) => {
        if (pendingRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        openAnnotationInIframe(e.clientX, e.clientY);
      };

      doc.addEventListener('mousemove', onMove);
      doc.addEventListener('mouseleave', onLeave);
      doc.addEventListener('click', onClick, true);
      iframe.addEventListener('mouseleave', onLeave);

      detachDoc = () => {
        doc.removeEventListener('mousemove', onMove);
        doc.removeEventListener('mouseleave', onLeave);
        doc.removeEventListener('click', onClick, true);
        iframe.removeEventListener('mouseleave', onLeave);
      };
    };

    attach();
    const onLoad = () => attach();
    iframe.addEventListener('load', onLoad);

    return () => {
      iframe.removeEventListener('load', onLoad);
      detachDoc?.();
    };
  }, [
    enabled,
    filePath,
    iframeRef,
    updateHoverInIframe,
    openAnnotationInIframe,
    crossOrigin,
    queryElementAt,
    zoomPercent,
  ]);

  useEffect(() => {
    if (crossOrigin) return;
    const iframe = iframeRef.current;
    if (!iframe || !enabled) return;
    const win = iframe.contentWindow;
    if (!win) return;

    const sync = () => {
      if (pendingRef.current?.element) {
        setHoverRect(elementRectInTopViewport(pendingRef.current.element, iframe));
        return;
      }
      const pt = lastIframePointRef.current;
      if (pt) {
        updateHoverInIframe(pt.x, pt.y);
      }
    };

    win.addEventListener('scroll', sync, true);
    win.addEventListener('resize', sync);
    const onViewportChange = () => sync();
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('scroll', onViewportChange);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => sync()) : null;
    ro?.observe(iframe);

    return () => {
      win.removeEventListener('scroll', sync, true);
      win.removeEventListener('resize', sync);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('scroll', onViewportChange);
      ro?.disconnect();
    };
  }, [enabled, iframeRef, pending, updateHoverInIframe, crossOrigin]);

  useEffect(() => {
    if (!enabled) {
      setPending(null);
      setComment('');
      setHoverRect(null);
    }
  }, [enabled]);

  const closePending = useCallback(() => {
    setPending(null);
    setComment('');
    setHoverRect(null);
  }, []);

  const submitAnnotation = useCallback(() => {
    const text = comment.trim();
    if (!text || !pending) return;

    const workspaceUrl = buildWorkspaceFileUrl(projectId, filePath, { includeToken: false, sourceId });
    mergeDataContextItems?.([
      {
        type: 'html_annotation',
        data: {
          projectId,
          filePath,
          workspaceUrl,
          selector: pending.selector,
          tagName: pending.tagName,
          textPreview: pending.textPreview,
          outerHtmlSnippet: pending.outerHtmlSnippet,
          comment: text,
        },
        hint:
          `User commented on an element in HTML file "${filePath}" (project id ${projectId}). ` +
          `CSS selector: ${pending.selector}. Tag: ${pending.tagName}. ` +
          `Visible text: ${pending.textPreview || '(empty)'}. ` +
          `User comment: ${text}. ` +
          `Use file_read on "${filePath}" to inspect or file_edit to change the page.`,
      },
    ]);
    closePending();
  }, [comment, pending, projectId, filePath, sourceId, mergeDataContextItems, closePending]);

  const popoverStyle = pending
    ? {
        top: Math.min(pending.clientY + 8, window.innerHeight - 220),
        left: Math.min(pending.clientX + 8, window.innerWidth - 320),
      }
    : undefined;

  const highlightLayer =
    hoverRect && enabled
      ? createPortal(
          <div
            className="fixed border-2 border-primary bg-primary/10 pointer-events-none rounded-sm box-border z-[99990]"
            style={{
              top: hoverRect.top,
              left: hoverRect.left,
              width: hoverRect.width,
              height: hoverRect.height,
            }}
          />,
          document.body,
        )
      : null;

  const popoverLayer =
    pending &&
    createPortal(
      <div
        className="fixed z-[99991] w-[300px] rounded-lg border border-gray-200 bg-white shadow-lg dark:border-border dark:bg-card p-3 pointer-events-auto"
        style={popoverStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-xs text-gray-500 dark:text-muted-foreground mb-1 truncate" title={pending.selector}>
          &lt;{pending.tagName}&gt; {pending.textPreview || pending.selector}
        </p>
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('base:common.html_annotation_placeholder', 'Add a comment for this element…')}
          className="min-h-[72px] text-sm mb-2"
          autoFocus
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={closePending}>
            {t('base:common.cancel', 'Cancel')}
          </Button>
          <Button type="button" size="sm" disabled={!comment.trim()} onClick={submitAnnotation}>
            {t('base:common.add_to_context', 'Add to context')}
          </Button>
        </div>
      </div>,
      document.body,
    );

  return (
    <>
      {highlightLayer}
      {popoverLayer}
    </>
  );
}
