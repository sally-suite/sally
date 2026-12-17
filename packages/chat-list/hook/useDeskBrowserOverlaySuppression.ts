import { useEffect } from 'react';
import {
  hideAllDeskBrowserSessions,
  requestDeskBrowserLayoutResync,
} from 'chat-list/utils/desk-browser-session';
import { hasDeskBrowserIpc } from 'chat-list/utils/desk-embedded-browser';

/**
 * Electron WebContentsView draws above the main React layer; hide it while a modal
 * (file picker, etc.) is open so the dialog is clickable.
 */
export function useDeskBrowserOverlaySuppression(suppress: boolean): void {
  useEffect(() => {
    if (!suppress || !hasDeskBrowserIpc()) return undefined;
    void hideAllDeskBrowserSessions();
    return () => {
      requestDeskBrowserLayoutResync();
    };
  }, [suppress]);
}