import { useEffect } from 'react';
import { hideAllDeskBrowserSessions } from 'chat-list/utils/desk-browser-session';
import { hasDeskBrowserIpc } from 'chat-list/utils/desk-embedded-browser';

/**
 * After a full UI reload, native WebContentsViews can outlive React — hide them until
 * a preview panel mounts and reports layout again.
 */
export function DeskBrowserUiSync() {
    useEffect(() => {
        if (!hasDeskBrowserIpc()) return;
        void hideAllDeskBrowserSessions();
    }, []);

    return null;
}