import type { NavigateFunction } from 'react-router-dom';
import { chatHomePath } from 'chat-list/utils/chat-project-path.enter';

/** Set when chat preview opens edit via window.open — drives back = close tab, not in-tab home. */
export const DOC_EDIT_OPENED_FROM_CHAT_KEY = 'sally_doc_edit_opened_from_chat';

export function markDocumentEditOpenedFromChat(): void {
  try {
    sessionStorage.setItem(DOC_EDIT_OPENED_FROM_CHAT_KEY, '1');
  } catch {
    /* private mode / quota */
  }
}

/**
 * Leave document edit page: if opened from project chat, close this tab (chat stays in the opener).
 * Otherwise navigate to project chat in this tab (direct link / bookmark / share).
 */
export function leaveDocumentWorkspace(
  projectId: number,
  navigate: NavigateFunction,
): void {
  let openedFromChat = false;
  try {
    openedFromChat = sessionStorage.getItem(DOC_EDIT_OPENED_FROM_CHAT_KEY) === '1';
    if (openedFromChat) {
      sessionStorage.removeItem(DOC_EDIT_OPENED_FROM_CHAT_KEY);
    }
  } catch {
    /* ignore */
  }

  const goHome = () => navigate(chatHomePath(projectId), { replace: true });

  if (openedFromChat) {
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.focus();
      }
    } catch {
      /* opener cross-origin or inaccessible */
    }
    window.close();
    window.setTimeout(goHome, 150);
    return;
  }

  goHome();
}
