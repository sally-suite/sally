import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import useChatState from 'chat-list/hook/useChatState';
import { Button } from 'chat-list/components/ui/button';
import { Textarea } from 'chat-list/components/ui/textarea';
import type { ImageAnnotateTool } from './image-preview-action-bar';
import { mergeImageAnnotationItem } from 'chat-list/utils/image-context';

interface ImgRect {
    left: number;
    top: number;
    width: number;
    height: number;
    naturalWidth: number;
    naturalHeight: number;
}

interface PendingMark {
    kind: 'point' | 'rect';
    x?: number;
    y?: number;
    x1?: number;
    y1?: number;
    x2?: number;
    y2?: number;
    clientX: number;
    clientY: number;
}

function findPreviewImage(host: HTMLElement | null): HTMLImageElement | null {
    if (!host) return null;
    return host.querySelector('.filumo-preview-host img, .filumo-viewer img, img');
}

function measureImage(el: HTMLImageElement): ImgRect | null {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        naturalWidth: el.naturalWidth || r.width,
        naturalHeight: el.naturalHeight || r.height,
    };
}

function toPercent(clientX: number, clientY: number, rect: ImgRect): { x: number; y: number } | null {
    if (
        clientX < rect.left || clientX > rect.left + rect.width ||
        clientY < rect.top || clientY > rect.top + rect.height
    ) {
        return null;
    }
    return {
        x: ((clientX - rect.left) / rect.width) * 100,
        y: ((clientY - rect.top) / rect.height) * 100,
    };
}

export interface ImagePreviewAnnotatorProps {
    enabled: boolean;
    tool: ImageAnnotateTool;
    filePath: string;
    projectId?: number;
    hostClassName?: string;
    presetSubmit?: { presetKey: string; promptHint: string } | null;
    onPresetConsumed?: () => void;
}

export default function ImagePreviewAnnotator({
    enabled,
    tool,
    filePath,
    projectId,
    hostClassName = 'filumo-preview-host',
    presetSubmit,
    onPresetConsumed,
}: ImagePreviewAnnotatorProps) {
    const { t } = useTranslation(['base']);
    const { dataContextItems, mergeDataContextItems } = useChatState();
    const dataContextItemsRef = useRef(dataContextItems);
    dataContextItemsRef.current = dataContextItems;
    const [imgRect, setImgRect] = useState<ImgRect | null>(null);
    const [pending, setPending] = useState<PendingMark | null>(null);
    const [comment, setComment] = useState('');
    const dragStart = useRef<{ x: number; y: number } | null>(null);
    const [draftRect, setDraftRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

    const syncRect = useCallback(() => {
        const host = document.querySelector(`.${hostClassName}`) as HTMLElement | null;
        const img = findPreviewImage(host);
        if (!img) {
            setImgRect(null);
            return;
        }
        setImgRect(measureImage(img));
    }, [hostClassName]);

    useEffect(() => {
        if (!enabled) {
            setPending(null);
            setComment('');
            setDraftRect(null);
            return;
        }
        syncRect();
        const host = document.querySelector(`.${hostClassName}`);
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncRect()) : null;
        if (host) ro?.observe(host);
        window.addEventListener('resize', syncRect);
        window.addEventListener('scroll', syncRect, true);
        return () => {
            ro?.disconnect();
            window.removeEventListener('resize', syncRect);
            window.removeEventListener('scroll', syncRect, true);
        };
    }, [enabled, syncRect, hostClassName]);

    useEffect(() => {
        if (!presetSubmit || !enabled) return;
        const host = document.querySelector(`.${hostClassName}`) as HTMLElement | null;
        const img = findPreviewImage(host);
        const rect = img ? measureImage(img) : null;
        const mark = {
            id: uuidv4(),
            kind: 'rect' as const,
            x1: 0,
            y1: 0,
            x2: 100,
            y2: 100,
            presetKey: presetSubmit.presetKey,
            comment: presetSubmit.promptHint,
        };
        const item = mergeImageAnnotationItem(dataContextItemsRef.current, filePath, projectId, mark);
        mergeDataContextItems?.([item]);
        onPresetConsumed?.();
    }, [presetSubmit, enabled, filePath, projectId, mergeDataContextItems, onPresetConsumed, hostClassName]);

    const submitMark = useCallback(() => {
        if (!pending) return;
        const text = comment.trim();
        const mark = {
            id: uuidv4(),
            kind: pending.kind,
            x: pending.x,
            y: pending.y,
            x1: pending.x1,
            y1: pending.y1,
            x2: pending.x2,
            y2: pending.y2,
            comment: text || undefined,
        };
        const item = mergeImageAnnotationItem(dataContextItems, filePath, projectId, mark);
        mergeDataContextItems?.([item]);
        setPending(null);
        setComment('');
        setDraftRect(null);
    }, [comment, pending, dataContextItems, filePath, projectId, mergeDataContextItems]);

    const onPointerDown = (e: React.PointerEvent) => {
        if (!enabled || !imgRect || tool !== 'rect') return;
        e.preventDefault();
        const p = toPercent(e.clientX, e.clientY, imgRect);
        if (!p) return;
        dragStart.current = p;
        setDraftRect({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: React.PointerEvent) => {
        if (!enabled || !imgRect || !dragStart.current) return;
        const p = toPercent(e.clientX, e.clientY, imgRect);
        if (!p) return;
        setDraftRect({
            x1: dragStart.current.x,
            y1: dragStart.current.y,
            x2: p.x,
            y2: p.y,
        });
    };

    const onPointerUp = (e: React.PointerEvent) => {
        if (!enabled || !imgRect || !dragStart.current) return;
        const start = dragStart.current;
        dragStart.current = null;
        const p = toPercent(e.clientX, e.clientY, imgRect);
        if (!p) {
            setDraftRect(null);
            return;
        }
        const x1 = Math.min(start.x, p.x);
        const y1 = Math.min(start.y, p.y);
        const x2 = Math.max(start.x, p.x);
        const y2 = Math.max(start.y, p.y);
        setDraftRect(null);
        setPending({
            kind: 'rect',
            x1,
            y1,
            x2,
            y2,
            clientX: e.clientX,
            clientY: e.clientY,
        });
        setComment('');
    };

    const onClick = (e: React.MouseEvent) => {
        if (!enabled || !imgRect || tool !== 'point') return;
        const p = toPercent(e.clientX, e.clientY, imgRect);
        if (!p) return;
        setPending({
            kind: 'point',
            x: p.x,
            y: p.y,
            clientX: e.clientX,
            clientY: e.clientY,
        });
        setComment('');
    };

    const overlay = enabled && imgRect && (
        <div
            className="fixed z-[99980] pointer-events-auto"
            style={{
                left: imgRect.left,
                top: imgRect.top,
                width: imgRect.width,
                height: imgRect.height,
            }}
            onClick={tool === 'point' ? onClick : undefined}
            onPointerDown={tool === 'rect' ? onPointerDown : undefined}
            onPointerMove={tool === 'rect' ? onPointerMove : undefined}
            onPointerUp={tool === 'rect' ? onPointerUp : undefined}
        >
            {draftRect && (
                <div
                    className="absolute border-2 border-primary bg-primary/15 rounded-sm pointer-events-none"
                    style={{
                        left: `${Math.min(draftRect.x1, draftRect.x2)}%`,
                        top: `${Math.min(draftRect.y1, draftRect.y2)}%`,
                        width: `${Math.abs(draftRect.x2 - draftRect.x1)}%`,
                        height: `${Math.abs(draftRect.y2 - draftRect.y1)}%`,
                    }}
                />
            )}
        </div>
    );

    const popoverLayer =
        pending &&
        createPortal(
            <div
                className="fixed z-[99991] w-[300px] rounded-lg border border-gray-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900 p-3"
                style={{
                    top: Math.min(pending.clientY + 8, window.innerHeight - 220),
                    left: Math.min(pending.clientX + 8, window.innerWidth - 320),
                }}
                onClick={(ev) => ev.stopPropagation()}
            >
                <p className="text-xs text-gray-500 dark:text-slate-400 mb-2">
                    {pending.kind === 'point'
                        ? t('base:common.image_point_mark', 'Point on image')
                        : t('base:common.image_rect_mark', 'Region on image')}
                </p>
                <Textarea
                    value={comment}
                    onChange={(ev) => setComment(ev.target.value)}
                    placeholder={t('base:common.html_annotation_placeholder', 'Add a comment…')}
                    className="min-h-[72px] text-sm mb-2"
                    autoFocus
                />
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setPending(null)}>
                        {t('base:common.cancel', 'Cancel')}
                    </Button>
                    <Button type="button" size="sm" onClick={submitMark}>
                        {t('base:common.add_to_context', 'Add to context')}
                    </Button>
                </div>
            </div>,
            document.body,
        );

    return (
        <>
            {overlay && createPortal(overlay, document.body)}
            {popoverLayer}
        </>
    );
}