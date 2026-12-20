import React, { useCallback, useMemo, useRef, useState } from 'react';
import { cn } from 'chat-list/lib/utils';

export interface UserMessageNavEntry {
  /** Message id (`data-message-id` anchor used for scroll navigation). */
  id: string;
  /** Index into the grouped render items (window coordinates). */
  index: number;
  /** Short text preview for the hover tooltip / aria-label. */
  excerpt: string;
}

interface UserMessageNavProps {
  entries: UserMessageNavEntry[];
  onNavigate: (entry: UserMessageNavEntry) => void;
  /**
   * Scroll-driven index: the user-message whose row is near the viewport
   * centre. Combined with `hovered` (mouse wins); drives widths/opacity/colour
   * but *not* tooltips — those only appear on real mouse interaction.
   */
  activeIndex?: number | null;
}

/** Bar width when idle (also the falloff floor). */
export const NAV_BAR_BASE_WIDTH = 10;
/** Widest bar = the hovered one. */
export const NAV_BAR_MAX_WIDTH = 20;
/** Gaussian decay radius: neighbours shrink progressively by distance. */
const NAV_BAR_SIGMA = 1.5;

/**
 * Dock-style hover falloff: width = BASE + (MAX - BASE) × exp(-(d/σ)²).
 * Exported for unit tests — the wave animation itself is pure CSS transition
 * on `width`, so React only needs to update the hovered index.
 */
export function navBarWidth(distance: number): number {
  const d = Math.max(0, distance);
  return NAV_BAR_BASE_WIDTH + (NAV_BAR_MAX_WIDTH - NAV_BAR_BASE_WIDTH) * Math.exp(-((d / NAV_BAR_SIGMA) ** 2));
}

/**
 * Vertical rail of user messages on the right edge of the chat area: one bar
 * per user message, evenly distributed. Hovering raises the hovered bar and
 * decays its neighbours (wave effect); clicking asks the parent to scroll to
 * the message. Desktop only (`hidden md:flex`) — hover interaction does not
 * translate to touch, and the rail must not fight mobile layout.
 */
export function UserMessageNav({ entries, onNavigate, activeIndex = null }: UserMessageNavProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  /**
   * Map the cursor's Y position inside the rail onto the nearest bar index.
   * Rail-level tracking (not per-bar onMouseEnter) keeps the gaps between the
   * 3px bars interactive. The rail uses justify-between, so each bar's logical
   * slot is exactly 1/entries.length of the rail height — linear mapping works.
   */
  const indexFromEvent = useCallback(
    (e: React.MouseEvent): number | null => {
      const rail = railRef.current;
      if (!rail || entries.length === 0) return null;
      const rect = rail.getBoundingClientRect();
      const rel = (e.clientY - rect.top) / rect.height; // 0..1
      return Math.max(0, Math.min(entries.length - 1, Math.round(rel * entries.length - 0.5)));
    },
    [entries.length],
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
      if (idx != null) onNavigate(entries[idx]);
    },
    [indexFromEvent, entries, onNavigate],
  );

  // Mouse hover wins over the scroll-driven activeIndex; clamp guards against
  // stale indices after a session switch.
  const effectiveHot = useMemo(() => {
    const raw = hovered ?? activeIndex;
    if (raw == null || entries.length === 0) return null;
    return Math.max(0, Math.min(entries.length - 1, raw));
  }, [hovered, activeIndex, entries.length]);

  const widths = useMemo(
    () => entries.map((_, i) => (effectiveHot == null ? NAV_BAR_BASE_WIDTH : navBarWidth(Math.abs(i - effectiveHot)))),
    [entries, effectiveHot],
  );

  return (
    <div
      ref={railRef}
      className="absolute right-1 top-1/2 z-10 hidden max-w-[40%] -translate-y-1/2 cursor-pointer items-end pointer-events-auto md:flex md:flex-col md:justify-between"
      style={{ height: `min(60vh, 100%, ${entries.length * 10}px)` }}
      onMouseMove={handleMove}
      onClick={handleClick}
      onMouseLeave={() => setHovered(null)}
    >
      {entries.map((entry, i) => {
        const isHot = effectiveHot === i;
        // Tooltip only on real mouse hover — scroll-driven hotness would spam it.
        const showTooltip = hovered !== null && isHot;
        return (
          <button
            key={entry.id}
            type="button"
            className={cn(
              'group relative h-[3px] min-h-0 rounded-full outline-none transition-[width,opacity,background-color] duration-[180ms] ease-out pointer-events-none',
              isHot ? 'bg-gray-500 dark:bg-muted-foreground' : 'bg-gray-300 dark:bg-muted-foreground/40',
            )}
            style={{
              width: widths[i],
              opacity: effectiveHot == null ? 0.6 : Math.max(0.4, 1 - Math.abs(i - effectiveHot) * 0.2),
            }}
            onFocus={() => setHovered(i)}
            aria-label={`#${i + 1} ${entry.excerpt}`}
          >
            {showTooltip && (
              <span className="pointer-events-none absolute right-full mr-1.5 max-w-[260px] truncate whitespace-nowrap rounded border border-border bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground shadow-sm">
                {`#${i + 1} · ${entry.excerpt}`}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
