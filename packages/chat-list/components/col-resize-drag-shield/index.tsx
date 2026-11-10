import React from 'react';

/** Full-screen layer so pointer events do not fall into nested iframes while resizing. */
export function ColResizeDragShield({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div
      className="fixed inset-0 z-[9999] cursor-col-resize touch-none"
      aria-hidden
      style={{ userSelect: 'none' }}
    />
  );
}
