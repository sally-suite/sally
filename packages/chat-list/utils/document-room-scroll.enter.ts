const FLASH_CLASS = 'doc-room-message-flash';

/** Scroll a Room message into view and briefly highlight it (reply quote jump). */
export function scrollToDocumentRoomMessage(messageId: string): boolean {
  if (!messageId || typeof document === 'undefined') return false;
  const el = document.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`);
  if (!(el instanceof HTMLElement)) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove(FLASH_CLASS);
  void el.offsetWidth;
  el.classList.add(FLASH_CLASS);
  window.setTimeout(() => el.classList.remove(FLASH_CLASS), 1200);
  return true;
}
