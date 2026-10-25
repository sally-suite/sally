/** Enterprise document share: permission revoked / link disabled (SSE → window). */

export const DOCUMENT_PERMISSION_CHANGE = 'document-permission-change';

export interface DocumentPermissionChangeDetail {
  projectId: number;
  filePath: string;
  permissionEpoch: number;
  reason: 'link_disabled' | 'guest_revoked';
  guestEmail?: string;
}

export function dispatchDocumentPermissionChange(detail: DocumentPermissionChangeDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DOCUMENT_PERMISSION_CHANGE, { detail }));
}
