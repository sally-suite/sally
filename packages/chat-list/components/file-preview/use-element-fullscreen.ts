import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 预览区「全屏」：应用内 fixed 层（由 panel 配合 portal 挂到 body）。
 */
export function useElementFullscreen<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }, []);

  const enterFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setIsFullscreen(true);
    requestAnimationFrame(() => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      ref.current?.querySelector('iframe')?.blur();
      ref.current?.focus({ preventScroll: true });
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((was) => {
      if (was) {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        }
        return false;
      }
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
      requestAnimationFrame(() => {
        (document.activeElement as HTMLElement | null)?.blur?.();
        ref.current?.querySelector('iframe')?.blur();
        ref.current?.focus({ preventScroll: true });
      });
      return true;
    });
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;

    const stop = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      setIsFullscreen(false);
    };

    window.addEventListener('keydown', stop, true);
    document.addEventListener('keydown', stop, true);
    const host = ref.current;
    host?.addEventListener('keydown', stop, true);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('sally-html-preview-fs-lock');

    return () => {
      window.removeEventListener('keydown', stop, true);
      document.removeEventListener('keydown', stop, true);
      host?.removeEventListener('keydown', stop, true);
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('sally-html-preview-fs-lock');
    };
  }, [isFullscreen]);

  return { ref, isFullscreen, toggleFullscreen, enterFullscreen, exitFullscreen, setFullscreen: setIsFullscreen };
}