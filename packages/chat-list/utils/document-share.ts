import { getShareSpaBase } from 'chat-list/utils/document-url';

/** Public document share URL (no project id in path). */
export function buildDocumentShareUrl(token: string, edit = false): string {
  const base = getShareSpaBase();
  const suffix = edit ? '/edit' : '';
  return `${base}#/share/d/${encodeURIComponent(token)}${suffix}`;
}
