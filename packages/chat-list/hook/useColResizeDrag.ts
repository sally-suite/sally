import { useCallback, useState } from 'react';

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export interface UseColResizeDragOptions {
  min: number;
  max: number;
  /** Map drag delta (clientX - startX) to new width from startWidth. */
  resolveWidth: (startWidth: number, deltaX: number) => number;
}

/**
 * Column resize drag that survives crossing iframes (HTML preview, OnlyOffice).
 * Pair with {@link ColResizeDragShield} while `isDragging` is true.
 */
export function useColResizeDrag(
  getStartWidth: () => number,
  setWidth: (width: number) => void,
  options: UseColResizeDragOptions,
) {
  const { min, max, resolveWidth } = options;
  const [isDragging, setIsDragging] = useState(false);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();

      const handle = e.currentTarget;
      handle.setPointerCapture(e.pointerId);

      setIsDragging(true);
      const startX = e.clientX;
      const startWidth = getStartWidth();

      const apply = (clientX: number) => {
        const deltaX = clientX - startX;
        setWidth(clamp(resolveWidth(startWidth, deltaX), min, max));
      };

      const end = (ev: PointerEvent) => {
        setIsDragging(false);
        try {
          handle.releasePointerCapture(ev.pointerId);
        } catch {
          // capture may already be released
        }
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', end);
        document.removeEventListener('pointercancel', end);
        document.body.style.removeProperty('cursor');
        document.body.style.removeProperty('user-select');
      };

      const onMove = (ev: PointerEvent) => {
        ev.preventDefault();
        apply(ev.clientX);
      };

      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', end);
      document.addEventListener('pointercancel', end);
    },
    [getStartWidth, setWidth, min, max, resolveWidth],
  );

  return { isDragging, handlePointerDown };
}
