import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X, Send, Link2, Save } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import api from '@api/index';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from 'chat-list/components/ui/dialog';
import { Button } from 'chat-list/components/ui/button';
import { chatActions } from 'chat-list/store/chat-adapter';
import { show, fail } from 'chat-list/components/ui/use-toast';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useDeskBrowserOverlaySuppression } from 'chat-list/hook/useDeskBrowserOverlaySuppression';

interface ISelection {
  left: number; // CSS px, viewport-relative
  top: number;
  width: number;
  height: number;
}

interface ISelectionRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Collect all visible PDF page canvases in the viewport:
 * - @file-viewer (desk/enterprise): canvases inside .sally-file-viewer-body's shadow DOM (.page canvas)
 * - Built-in PdfRenderer (dev/generic): canvases under [data-page-number] page containers
 */
function collectPdfCanvases(): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [];
  const pushAll = (list: NodeListOf<HTMLCanvasElement>) => {
    list.forEach((c) => {
      if (!out.includes(c)) out.push(c);
    });
  };
  // shadow DOM variant
  document.querySelectorAll<HTMLElement>('.sally-file-viewer-body').forEach((body) => {
    if (body.shadowRoot) {
      pushAll(body.shadowRoot.querySelectorAll<HTMLCanvasElement>('.page canvas'));
    }
  });
  // built-in variant
  pushAll(document.querySelectorAll<HTMLCanvasElement>('[data-page-number] canvas'));
  // Skip canvases without rendered size
  return out.filter((c) => {
    const box = c.getBoundingClientRect();
    return box.width > 2 && box.height > 2;
  });
}

function intersectArea(a: ISelectionRect, b: ISelectionRect): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Uint8Array → base64, chunked to avoid stack overflow on large files */
function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

/** PDF region capture → action panel (thumbnail + comment + send to AI / add to context / save to images).
 * onClose fires when the whole capture flow ends (Esc during selection or panel closed); the caller exits capture mode on it. */
const PdfRegionCapture: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { t } = useTranslation(['base']);
  const [selection, setSelection] = useState<ISelection | null>(null);
  const [confirming, setConfirming] = useState(false);
  const selectionRef = useRef<ISelection | null>(null);
  const confirmingRef = useRef(false);
  const draggingRef = useRef<{ startX: number; startY: number } | null>(null);
  const dragListenersRef = useRef<{ move: (e: MouseEvent) => void; up: () => void } | null>(null);

  const [screenshotBlob, setScreenshotBlob] = useState<Blob | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [showActionPanel, setShowActionPanel] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [savingToImages, setSavingToImages] = useState(false);
  const [savedImagePath, setSavedImagePath] = useState<string | null>(null);

  const currentProject = useProjectStore((s) => s.currentProject);
  const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);

  // Desktop embedded browser (WebContentsView) overlays dialogs; hide it while the panel is open (skipped off desktop)
  useDeskBrowserOverlaySuppression(showActionPanel);

  useEffect(() => { selectionRef.current = selection; }, [selection]);
  useEffect(() => { confirmingRef.current = confirming; }, [confirming]);

  useEffect(() => {
    return () => {
      if (dragListenersRef.current) {
        window.removeEventListener('mousemove', dragListenersRef.current.move);
        window.removeEventListener('mouseup', dragListenersRef.current.up);
        dragListenersRef.current = null;
      }
      if (screenshotUrl) {
        URL.revokeObjectURL(screenshotUrl);
      }
    };
  }, [screenshotUrl]);

  // Hide PDF annotation highlights during capture (z-index 70/220 sits above the Dialog's z-50)
  useEffect(() => {
    document.body.classList.add('pdf-capture-active');
    return () => document.body.classList.remove('pdf-capture-active');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showActionPanel) {
          closeActionPanel();
        } else {
          onClose?.();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showActionPanel]);

  const resetToDrawing = () => {
    confirmingRef.current = false;
    setConfirming(false);
    selectionRef.current = null;
    setSelection(null);
  };

  const closeActionPanel = () => {
    if (screenshotUrl) URL.revokeObjectURL(screenshotUrl);
    setScreenshotUrl(null);
    setScreenshotBlob(null);
    setShowActionPanel(false);
    setCommentText('');
    setSavedImagePath(null);
    setSavingToImages(false);
    // Closing the panel ends the whole capture flow and exits capture mode (no return to selection)
    onClose?.();
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (confirmingRef.current) return;
    if (showActionPanel) return;
    draggingRef.current = { startX: e.clientX, startY: e.clientY };
    const initSel: ISelection = { left: e.clientX, top: e.clientY, width: 0, height: 0 };
    selectionRef.current = initSel;
    setSelection(initSel);

    const onMove = (ev: MouseEvent) => {
      const d = draggingRef.current;
      if (!d) return;
      const left = Math.min(ev.clientX, d.startX);
      const top = Math.min(ev.clientY, d.startY);
      const width = Math.abs(ev.clientX - d.startX);
      const height = Math.abs(ev.clientY - d.startY);
      const sel: ISelection = { left, top, width, height };
      selectionRef.current = sel;
      setSelection(sel);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      dragListenersRef.current = null;
      draggingRef.current = null;
      const sel = selectionRef.current;
      if (sel && sel.width > 5 && sel.height > 5) {
        confirmingRef.current = true;
        setConfirming(true);
      }
    };
    dragListenersRef.current = { move: onMove, up: onUp };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleConfirm = () => {
    const sel = selectionRef.current;
    if (!sel) return;
    const selRect: ISelectionRect = {
      left: sel.left,
      top: sel.top,
      right: sel.left + sel.width,
      bottom: sel.top + sel.height,
    };

    let best: HTMLCanvasElement | null = null;
    let bestArea = 0;
    for (const canvas of collectPdfCanvases()) {
      const box = canvas.getBoundingClientRect();
      const area = intersectArea(selRect, {
        left: box.left,
        top: box.top,
        right: box.right,
        bottom: box.bottom,
      });
      if (area > bestArea) {
        bestArea = area;
        best = canvas;
      }
    }

    if (!best || bestArea === 0) {
      show(t('base:common.pdf_shot_select_area', '请框选 PDF 里的图表、公式等内容'), 2500);
      resetToDrawing();
      return;
    }

    cropPdfCanvas(best, selRect);
  };

  const cropPdfCanvas = (best: HTMLCanvasElement, selRect: ISelectionRect) => {
    const box = best.getBoundingClientRect();
    const ix1 = Math.max(selRect.left, box.left);
    const iy1 = Math.max(selRect.top, box.top);
    const ix2 = Math.min(selRect.right, box.right);
    const iy2 = Math.min(selRect.bottom, box.bottom);
    const scaleX = best.width / box.width;
    const scaleY = best.height / box.height;
    const sx = Math.round((ix1 - box.left) * scaleX);
    const sy = Math.round((iy1 - box.top) * scaleY);
    const sw = Math.max(1, Math.round((ix2 - ix1) * scaleX));
    const sh = Math.max(1, Math.round((iy2 - iy1) * scaleY));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      fail(t('base:common.pdf_shot_capture_failed', '截图生成失败，请重试'), 3000);
      resetToDrawing();
      return;
    }
    ctx.drawImage(best, sx, sy, sw, sh, 0, 0, sw, sh);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          fail(t('base:common.pdf_shot_capture_failed', '截图生成失败，请重试'), 3000);
          resetToDrawing();
          return;
        }
        resetToDrawing();
        setScreenshotBlob(blob);
        setScreenshotUrl(URL.createObjectURL(blob));
        setShowActionPanel(true);
      },
      'image/png'
    );
  };

  /** Saves the blob to images/xxx.png under the project root; returns the relative path */
  const saveToImages = async (): Promise<string | null> => {
    if (!screenshotBlob) return null;
    if (savedImagePath) return savedImagePath;

    setSavingToImages(true);
    try {
      const bytes = new Uint8Array(await screenshotBlob.arrayBuffer());
      const base64 = uint8ToBase64(bytes);
      const fileName = `pdf-screenshot-${Date.now()}.png`;
      const filePath = `images/${fileName}`;
      await api.fileWrite({
        projectId: currentProject.id,
        filePath,
        content: base64,
        encoding: 'base64',
      });
      setSavedImagePath(filePath);
      return filePath;
    } catch (err: any) {
      fail(t('base:common.pdf_shot_save_failed', '保存失败：{{msg}}', { msg: err?.message || '请重试' }), 3000);
      return null;
    } finally {
      setSavingToImages(false);
    }
  };

  /** Send to chat: text + image as a parts message via sendMsg (image → base64 for the multimodal model).
   * sendMsg only resolves after a full agent turn, so don't await it — close the panel and exit capture mode right after sending. */
  const handleSendToChat = () => {
    if (!screenshotBlob) return;
    const sendMsg = chatActions.sendMsg;
    if (!sendMsg) {
      fail(t('base:common.pdf_shot_no_session', '当前会话不可用，无法发送'), 3000);
      return;
    }
    const file = new File([screenshotBlob], `pdf-screenshot-${Date.now()}.png`, { type: 'image/png' });
    // ChatState.sendMsg is declared void but actually returns a Promise; wrap it for error handling
    Promise.resolve(sendMsg({
      _id: uuidv4(),
      type: 'parts',
      // Fall back to a default question so the model isn't handed a bare image
      text: commentText || t('base:common.pdf_shot_default_question', '请帮我分析解释这张 PDF 截图'),
      files: [file],
      position: 'right',
      role: 'user',
    })).catch((err: any) => {
      fail(t('base:common.pdf_shot_send_failed', '发送失败：{{msg}}', { msg: err?.message || '请重试' }), 3000);
    });
    closeActionPanel();
  };

  const handleAddToContext = async () => {
    if (!screenshotBlob) return;
    const path = await saveToImages();
    if (!path) return;
    mergeDataContextItems([{
      type: 'pdf_screenshot',
      data: { path, comment: commentText || '' },
      hint: `PDF 截图${commentText ? ' — ' + commentText : ''}（路径：${path}）`,
    }]);
    show(t('base:common.pdf_shot_added_context', '已加入上下文'), 2500);
    closeActionPanel();
  };

  const handleOnlySaveToImages = async () => {
    const path = await saveToImages();
    if (path) {
      show(t('base:common.pdf_shot_saved_to', '已保存到 {{path}}', { path }), 2500);
    }
  };

  const overlayStyle: React.CSSProperties = {
    position: 'fixed',
    inset: 0,
    zIndex: 2147483647,
    cursor: showActionPanel ? 'default' : (confirming ? 'default' : 'crosshair'),
    userSelect: 'none',
    // The panel Dialog mounts on document.body at z-50, below this overlay;
    // release this layer's pointer events while open so the Dialog stays interactive
    pointerEvents: showActionPanel ? 'none' : 'auto',
  };

  return (
    <>
      <style>{'.pdf-capture-active [data-pdf-comment-box]{display:none !important;}'}</style>
      <div style={overlayStyle} onMouseDown={handleMouseDown}>
      {selection && !showActionPanel && (
        <div
          style={{
            position: 'absolute',
            left: selection.left,
            top: selection.top,
            width: selection.width,
            height: selection.height,
            border: '1.5px solid #3b82f6',
            background: 'rgba(59,130,246,0.12)',
            boxShadow: '0 0 0 1px rgba(255,255,255,0.5) inset',
            pointerEvents: confirming ? 'auto' : 'none',
          }}
        >
          {confirming && (
            <ConfirmToolbar selection={selection} onCancel={resetToDrawing} onConfirm={handleConfirm} />
          )}
        </div>
      )}

      {!showActionPanel && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/80 px-4 py-1.5 text-xs text-white shadow-lg">
          {confirming
            ? t('base:common.pdf_shot_hint_confirm', '点击 ✓ 确认 · Esc 取消')
            : t('base:common.pdf_shot_hint_drag', '拖动框选要提问的图表或公式 · Esc 取消')}
        </div>
      )}
      </div>

      {/* Panel uses the project Dialog, so theme tokens follow light/dark */}
      {showActionPanel && screenshotUrl && (
        <Dialog open onOpenChange={(open) => { if (!open) closeActionPanel(); }}>
          <DialogContent className="max-w-[520px] gap-4">
            <DialogHeader>
              <div className="flex items-center gap-2">
                <DialogTitle className="text-base">{t('base:common.pdf_shot_title', 'PDF 截图')}</DialogTitle>
                {savedImagePath && (
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    ✓ {t('base:common.pdf_shot_saved', '已存 {{path}}', { path: savedImagePath })}
                  </span>
                )}
              </div>
            </DialogHeader>

            <div className="flex justify-center">
              <img
                src={screenshotUrl}
                alt={t('base:common.pdf_shot_title', 'PDF 截图')}
                className="max-h-[220px] max-w-full rounded-md border border-border object-contain"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t('base:common.pdf_shot_question_label', '想问什么（可选）')}</label>
              <textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={t('base:common.pdf_shot_question_placeholder', '例如：解释一下这个公式 / 分析这张示意图…')}
                rows={2}
                className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="default"
                onClick={handleSendToChat}
              >
                <Send className="mr-1.5 h-4 w-4" />
                {t('base:common.pdf_shot_send_ai', '发给 AI 分析')}
              </Button>
              <Button
                variant="outline"
                onClick={handleAddToContext}
                disabled={savingToImages}
              >
                <Link2 className="mr-1.5 h-4 w-4" />
                {t('base:common.pdf_shot_add_context', '添加到上下文')}
              </Button>
              <Button
                variant="outline"
                onClick={handleOnlySaveToImages}
                disabled={savingToImages || !!savedImagePath}
              >
                <Save className="mr-1.5 h-4 w-4" />
                {savingToImages
                  ? t('base:common.pdf_shot_saving', '保存中…')
                  : (savedImagePath ? t('base:common.pdf_shot_saved_done', '已保存') : t('base:common.pdf_shot_save_images', '保存到 images'))}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};

/**
 * Confirm/cancel toolbar, fixed in viewport coords: above the selection when it fits, else docked to the viewport bottom.
 */
const ConfirmToolbar: React.FC<{
  selection?: ISelection | null;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ selection, onCancel, onConfirm }) => {
  const TOOLBAR_H = 36;
  const TOOLBAR_W = 68;
  const margin = 6;
  const W = window.innerWidth;
  const H = window.innerHeight;

  let top;
  if (selection && selection.top >= TOOLBAR_H + margin) {
    top = selection.top - TOOLBAR_H - margin;
  } else if (selection && selection.top + selection.height + TOOLBAR_H + margin <= H) {
    top = selection.top + selection.height + margin;
  } else {
    top = H - TOOLBAR_H - 4;
  }
  const left = selection
    ? Math.min(
        Math.max(4, selection.left + selection.width - TOOLBAR_W),
        W - TOOLBAR_W - 4
      )
    : W / 2 - TOOLBAR_W / 2;

  return (
    <div
      className="fixed flex items-center gap-1 rounded-md border border-border bg-popover text-popover-foreground px-1.5 py-1 shadow-lg"
      style={{
        left,
        top,
        zIndex: 2147483647,
        pointerEvents: 'auto',
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7"
        onClick={onCancel}
        title="取消 (Esc)"
      >
        <X className="h-4 w-4" />
      </Button>
      <Button
        variant="default"
        size="icon"
        className="h-7 w-7"
        onClick={onConfirm}
        title="确认截图"
      >
        <Check className="h-4 w-4" />
      </Button>
    </div>
  );
};

export default PdfRegionCapture;
