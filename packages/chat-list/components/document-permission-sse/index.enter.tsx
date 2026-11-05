import React, { useContext, useEffect } from 'react';
import { getToken } from 'chat-list/local/local';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { UserContext } from 'chat-list/store/userContext';
import {
  dispatchDocumentPermissionChange,
  type DocumentPermissionChangeDetail,
} from 'chat-list/utils/document-permission-events.enter';

export interface DocumentPermissionSseProps {
  projectId: number;
  filePath: string;
}

/**
 * Enterprise only: subscribe to document thread SSE for permission.change (revoke / disable link).
 */
const DocumentPermissionSseEnter: React.FC<DocumentPermissionSseProps> = ({
  projectId,
  filePath,
}) => {
  const { user } = useContext(UserContext);
  const userEmail = user?.email?.trim().toLowerCase() || '';

  useEffect(() => {
    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) return;

    let source: EventSource | null = null;
    let disposed = false;

    (async () => {
      const token = await getToken();
      if (disposed) return;
      const shareToken = getDocumentSession()?.shareToken;
      const origin = SHEET_CHAT_SITE || window.location.origin;
      const qs = new URLSearchParams({
        projectId: String(projectId),
        filePath,
      });
      if (token) qs.set('token', token);
      if (shareToken) qs.set('shareToken', shareToken);
      source = new EventSource(`${origin}/api/document/thread/events?${qs.toString()}`);

      source.addEventListener('permission.change', (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data) as DocumentPermissionChangeDetail;
          if (data.guestEmail) {
            const target = data.guestEmail.trim().toLowerCase();
            if (userEmail && target !== userEmail) return;
          }
          dispatchDocumentPermissionChange(data);
        } catch {
          // ignore
        }
      });
    })();

    return () => {
      disposed = true;
      source?.close();
    };
  }, [projectId, filePath, userEmail]);

  return null;
};

export default DocumentPermissionSseEnter;
