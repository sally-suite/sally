import api from '@api/index';
import { getDocumentSession } from 'chat-list/utils/document-session';

export type DocumentLeaseKind = 'paragraph' | 'table' | 'bookmark' | 'range' | 'document';

export interface DocumentLeaseScope {
  kind: DocumentLeaseKind;
  key: string;
}

/** Acquire scope lock before doc-agent tools mutate a region (P2). */
export async function acquireDocumentLeaseScope(
  scope: DocumentLeaseScope,
): Promise<{ ok: true } | { ok: false; holderEmail?: string }> {
  const session = getDocumentSession();
  if (!session?.browserSessionId) {
    return { ok: true };
  }
  try {
    await api.documentLeaseAcquire({
      projectId: session.projectId,
      filePath: session.filePath,
      sessionId: session.browserSessionId,
      scope,
      ...(session.shareToken ? { shareToken: session.shareToken } : {}),
    });
    return { ok: true };
  } catch (e: unknown) {
    const err = e as { code?: number; message?: string; data?: { conflict?: { email?: string } } };
    if (err?.code === 409) {
      return {
        ok: false,
        holderEmail: err.data?.conflict?.email,
      };
    }
    console.warn('[document-lease] acquire failed', e);
    return { ok: true };
  }
}

export async function releaseDocumentLeaseScope(scope?: DocumentLeaseScope): Promise<void> {
  const session = getDocumentSession();
  if (!session?.browserSessionId) return;
  try {
    await api.documentLeaseRelease({
      projectId: session.projectId,
      filePath: session.filePath,
      sessionId: session.browserSessionId,
      scope,
      ...(session.shareToken ? { shareToken: session.shareToken } : {}),
    });
  } catch (e) {
    console.warn('[document-lease] release failed', e);
  }
}
