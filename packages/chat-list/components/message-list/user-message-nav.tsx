import React, { useMemo, useState } from 'react';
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
}

/** Bar width when idle (also the falloff floor). */
export const NAV_BAR_BASE_WIDTH = 10;
/** Widest bar = the hovered one. */
export const NAV_BAR_MAX_WIDTH = 36;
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
export function UserMessageNav({ entries, onNavigate }: UserMessageNavProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  const widths = useMemo(
    () => entries.map((_, i) => (hovered == null ? NAV_BAR_BASE_WIDTH : navBarWidth(Math.abs(i - hovered)))),
    [entries, hovered],
  );

  return (
    <div
      className="absolute right-1 top-1/2 z-10 hidden max-w-[40%] -translate-y-1/2 items-end pointer-events-none md:flex md:flex-col md:justify-between"
      style={{ height: `min(60vh, 100%, ${entries.length * 26}px)` }}
      onMouseLeave={() => setHovered(null)}
    >
      {entries.map((entry, i) => {
        const isHot = hovered === i;
        return (
          <button
            key={entry.id}
            type="button"
            className={cn(
              'group relative h-5 min-h-0 rounded-full outline-none transition-[width,opacity,background-color] duration-[180ms] ease-out pointer-events-auto',
              isHot ? 'bg-gray-500 dark:bg-muted-foreground' : 'bg-gray-300 dark:bg-muted-foreground/40',
            )}
            style={{
              width: widths[i],
              opacity: hovered == null ? 0.6 : Math.max(0.4, 1 - Math.abs(i - hovered) * 0.2),
            }}
            onMouseEnter={() => setHovered(i)}
            onFocus={() => setHovered(i)}
            onClick={() => onNavigate(entry)}
            aria-label={`#${i + 1} ${entry.excerpt}`}
          >
            <span className="pointer-events-none absolute right-full mr-1.5 hidden max-w-[260px] truncate whitespace-nowrap rounded border border-border bg-background px-1.5 py-0.5 text-[11px] text-muted-foreground shadow-sm group-hover:block group-focus-visible:block">
              {`#${i + 1} · ${entry.excerpt}`}
            </span>
          </button>
        );
      })}
    </div>
  );
}
