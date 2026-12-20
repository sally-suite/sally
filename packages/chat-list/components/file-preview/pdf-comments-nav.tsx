import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import { navBarWidth } from 'chat-list/components/message-list/user-message-nav';
import PdfCommentCard from './pdf-comment-card';
import type { PdfComment } from 'chat-list/workspace-preview/pdf-comments';

/**
 * PDF comment nav rail on the preview's right edge, one bar per comment.
 *
 * Reuses `user-message-nav`'s dock-style wave animation (`navBarWidth` gaussian
 * falloff + rail-level mousemove mapped to the nearest bar). Hover shows the
 * comment card, click jumps via the parent's `focusComment`. Moving into the
 * card keeps it visible: it blocks mousemove bubbling so the rail doesn't
 * re-map hover by Y and make the card jump. Desktop only — hover doesn't
 * fit touch.
 */

export interface PdfCommentsNavProps {
    /** All comments, sorted by page / in-page position. */
    comments: PdfComment[];
    /** Scroll-driven active comment index (near viewport center); hover wins. */
    activeIndex?: number | null;
    /** Base z-index matching the highlight layer (pass higher for fullscreen). */
    overlayZIndex?: number;
    onNavigate: (comment: PdfComment) => void;
}

/** Width bounds and falloff radius kept in sync with user-message-nav. */
const NAV_BAR_BASE_WIDTH = 10;
const NAV_BAR_MAX_WIDTH = 20;

export default function PdfCommentsNav({
    comments,
    activeIndex = null,
    overlayZIndex = 70,
    onNavigate,
}: PdfCommentsNavProps) {
    const { t } = useTranslation(['base']);
    const [hovered, setHovered] = useState<number | null>(null);
    const railRef = useRef<HTMLDivElement>(null);

    const indexFromEvent = useCallback(
        (e: React.MouseEvent): number | null => {
            const rail = railRef.current;
            if (!rail || comments.length === 0) return null;
            const rect = rail.getBoundingClientRect();
            const rel = (e.clientY - rect.top) / rect.height;
            return Math.max(0, Math.min(comments.length - 1, Math.round(rel * comments.length - 0.5)));
        },
        [comments.length],
    );

    const handleMove = useCallback(
        (e: React.MouseEvent) => {
            const idx = indexFromEvent(e);
            if (idx != null) setHovered(idx);
        },
        [indexFromEvent],
    );

    const handleClick = useCallback(
        (e: React.MouseEvent) => {
            const idx = indexFromEvent(e);
            if (idx != null) onNavigate(comments[idx]);
        },
        [indexFromEvent, comments, onNavigate],
    );

    const effectiveHot = useMemo(() => {
        const raw = hovered ?? activeIndex;
        if (raw == null || comments.length === 0) return null;
        return Math.max(0, Math.min(comments.length - 1, raw));
    }, [hovered, activeIndex, comments.length]);

    const widths = useMemo(
        () => comments.map((_, i) => (effectiveHot == null ? NAV_BAR_BASE_WIDTH : navBarWidth(Math.abs(i - effectiveHot)))),
        [comments, effectiveHot],
    );

    if (comments.length === 0) return null;

    return (
        <div
            ref={railRef}
            className="absolute right-1 top-1/2 z-10 hidden max-w-[40%] -translate-y-1/2 cursor-pointer items-end pointer-events-auto md:flex md:flex-col md:justify-between"
            style={{ height: `min(70%, ${comments.length * 12}px)`, zIndex: overlayZIndex + 10 }}
            onMouseMove={handleMove}
            onClick={handleClick}
            onMouseLeave={() => setHovered(null)}
            data-pdf-comments-nav=""
        >
            {comments.map((comment, i) => {
                const isHot = effectiveHot === i;
                const isAgent = comment.author === 'agent';
                // Card only on real rail hover; scroll-driven activeIndex just
                // lights the bar. The card is interactive (pointer-events-auto):
                // moving into it stays inside the rail subtree, so mouseleave
                // never fires and the card stays visible.
                const showCard = hovered !== null && isHot;
                const excerpt = (comment.body || comment.quote).slice(0, 60);
                return (
                    <button
                        key={comment.id}
                        type="button"
                        className={cn(
                            'group relative h-[3px] min-h-0 rounded-full outline-none transition-[width,opacity,background-color] duration-[180ms] ease-out pointer-events-none',
                            isAgent
                                ? (isHot ? 'bg-sky-500' : 'bg-sky-400/60')
                                : (isHot ? 'bg-amber-500' : 'bg-amber-400/60'),
                        )}
                        style={{
                            width: widths[i],
                            opacity: effectiveHot == null ? 0.6 : Math.max(0.4, 1 - Math.abs(i - effectiveHot) * 0.2),
                        }}
                        onFocus={() => setHovered(i)}
                        aria-label={t('base:common.pdf_comment_page', 'Page {{page}}', { page: comment.page }) + ` ${excerpt}`}
                    >
                        {showCard && (
                            <span
                                className="pointer-events-auto absolute right-full top-1/2 z-10 mr-1.5 -translate-y-1/2 after:absolute after:-right-2 after:inset-y-0 after:w-2 after:content-['']"
                                onClick={(event) => event.stopPropagation()}
                                // Stop propagation: rail mousemove re-maps hover
                                // by Y, so a card taller than its bar would steal
                                // hover onto another comment.
                                onMouseMove={(event) => event.stopPropagation()}
                            >
                                <PdfCommentCard comment={comment} />
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
