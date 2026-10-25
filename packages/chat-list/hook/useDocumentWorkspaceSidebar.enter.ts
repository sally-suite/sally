import { useCallback, useState } from 'react';
import { useColResizeDrag } from 'chat-list/hook/useColResizeDrag.enter';

const STORAGE_WIDTH = 'sally-document-workspace-chat-width';
const STORAGE_COLLAPSED = 'sally-document-workspace-chat-collapsed';

export const DOCUMENT_WORKSPACE_SIDEBAR_RAIL_WIDTH = 48;

const MIN_WIDTH = 280;
const MAX_WIDTH = 720;

const readDefaultWidth = (): number => {
  if (typeof window === 'undefined') return 360;
  const saved = localStorage.getItem(STORAGE_WIDTH);
  if (saved) {
    const n = parseInt(saved, 10);
    if (Number.isFinite(n)) return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, n));
  }
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(window.innerWidth * 0.3)));
};

export function useDocumentWorkspaceSidebar() {
  const [sidebarWidth, setSidebarWidth] = useState(readDefaultWidth);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_COLLAPSED) === 'true';
  });
  const toggleCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_COLLAPSED, String(next));
      return next;
    });
  }, []);

  const { isDragging, handlePointerDown: handleResizePointerDown } = useColResizeDrag(
    () => sidebarWidth,
    (newWidth) => {
      setSidebarWidth(newWidth);
      localStorage.setItem(STORAGE_WIDTH, String(newWidth));
    },
    {
      min: MIN_WIDTH,
      max: MAX_WIDTH,
      resolveWidth: (startWidth, deltaX) => startWidth - deltaX,
    },
  );

  return {
    sidebarWidth,
    sidebarCollapsed,
    isDragging,
    toggleCollapsed,
    handleResizePointerDown,
  };
}
