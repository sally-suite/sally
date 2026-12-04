/** Document room collab — console diagnostics. Set DEBUG_DOC_ROOM=0 to silence. */
export function logDocRoom(scope: string, message: string, data?: Record<string, unknown>): void {
  try {
    if (localStorage.getItem('DEBUG_DOC_ROOM') === '0') return;
  } catch {
    // ignore
  }
  if (data !== undefined) {
    console.log(`[doc-room:${scope}] ${message}`, data);
  } else {
    console.log(`[doc-room:${scope}] ${message}`);
  }
}
