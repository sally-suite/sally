const STORAGE_PREFIX = 'documentChatNoticeDismissed:';

export function isDocumentChatNoticeDismissed(noticeId: string): boolean {
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}${noticeId}`) === '1';
  } catch {
    return false;
  }
}

export function dismissDocumentChatNotice(noticeId: string): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${noticeId}`, '1');
  } catch {
    // ignore
  }
}

/** Dismiss all document workspace chat strip hints (room / solo / future). */
/** @see DocumentChatNoticeBar noticeId */
export const DOCUMENT_CHAT_COLLAB_STRIP_ID = 'doc-collab-strip';
