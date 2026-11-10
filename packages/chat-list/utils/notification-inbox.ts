export const NOTIFICATION_INBOX_CHANGED = 'notification_inbox_changed';

export function emitNotificationInboxChanged(): void {
  window.dispatchEvent(new CustomEvent(NOTIFICATION_INBOX_CHANGED));
}
