import React from 'react';

/** SVG paths from @filumo/dom shell icons (keep in sync with filumo fullscreen controls). */
const SHELL_ICON_PATHS = {
  fullscreen: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  exitFullscreen: 'M9 3v6H3M21 9h-6V3M15 21v-6h6M3 15h6v6',
  zoomOut: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21M7.5 10.5h6',
  zoomIn: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21M7.5 10.5h6M10.5 7.5v6',
} as const;

export type FilumoShellIconName = keyof typeof SHELL_ICON_PATHS;

export function FilumoShellIcon({ name }: { name: FilumoShellIconName }) {
  return (
    <svg
      className="filumo-icon pointer-events-none"
      viewBox="0 0 24 24"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable={false}
    >
      <path d={SHELL_ICON_PATHS[name]} />
    </svg>
  );
}
