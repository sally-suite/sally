import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, ImageOff } from "lucide-react";
import { getImagePreviewUrl } from './image-preview';

export interface IHoverPreviewState {
    path: string;
    name: string;
    /** Bounding rect of the hovered row, used to position the card */
    rect: DOMRect;
}

const CARD_WIDTH = 200;
const CARD_HEIGHT = 160;
const GAP = 8;
const VIEWPORT_MARGIN = 8;

/**
 * Floating image preview card, rendered once at FileList level.
 * Positioned with `position: fixed` so it is not clipped by the
 * scrollable file list container.
 */
export default function ImageHoverCard({ preview }: { preview: IHoverPreviewState | null }) {
    const { t } = useTranslation(['base']);
    const [url, setUrl] = useState<string | null>(null);
    const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');

    useEffect(() => {
        if (!preview) {
            return;
        }
        let cancelled = false;
        setStatus('loading');
        setUrl(null);
        getImagePreviewUrl(preview.path).then((u) => {
            if (cancelled) return;
            if (u) {
                setUrl(u);
                setStatus('ok');
            } else {
                setStatus('error');
            }
        });
        return () => {
            cancelled = true;
        };
    }, [preview?.path]);

    if (!preview) {
        return null;
    }

    // Anchor the card at the row's top-right corner, with the card's bottom
    // edge aligned to the row's top edge.
    let top = preview.rect.top - CARD_HEIGHT;
    // Not enough room above: flip below the row instead.
    if (top < VIEWPORT_MARGIN) {
        top = preview.rect.bottom + GAP;
    }
    // Align the card's right edge with the row's right edge, clamped to viewport.
    let left = preview.rect.right - CARD_WIDTH;
    left = Math.min(Math.max(left, VIEWPORT_MARGIN), window.innerWidth - CARD_WIDTH - VIEWPORT_MARGIN);

    // Portal to body: dialogs use transform (centering translate) + overflow-hidden,
    // which would both re-anchor and clip a `position: fixed` descendant.
    return createPortal(
        <div
            className="fixed z-[100200] pointer-events-none rounded-lg overflow-hidden border border-gray-200 dark:border-border bg-white dark:bg-card shadow-lg"
            style={{ left, top, width: CARD_WIDTH, height: CARD_HEIGHT }}
        >
            <div className="flex items-center justify-center w-full h-full">
                {status === 'loading' && <Loader2 className="h-5 w-5 text-gray-400 dark:text-muted-foreground animate-spin" />}
                {status === 'error' && (
                    <div className="flex flex-col items-center gap-1 text-gray-400 dark:text-muted-foreground">
                        <ImageOff className="h-5 w-5" />
                        <span className="text-[10px]">{t('base:common.image_no_preview', 'No preview')}</span>
                    </div>
                )}
                {status === 'ok' && url && (
                    <img
                        src={url}
                        alt={preview.name}
                        className="max-w-full max-h-full object-contain"
                        draggable={false}
                    />
                )}
            </div>
            <div className="absolute bottom-0 left-0 right-0 px-1.5 py-0.5 bg-black/60 text-white text-[10px] truncate">
                {preview.name}
            </div>
        </div>,
        document.body
    );
}
