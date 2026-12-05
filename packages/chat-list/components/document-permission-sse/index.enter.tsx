import React, { useContext, useEffect } from 'react';
import { getToken } from 'chat-list/local/local';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { openReconnectingEventSource } from 'chat-list/utils/reconnecting-event-source';
import { UserContext } from 'chat-list/store/userContext';
import {
  dispatchDocumentPermissionChange,
  type DocumentPermissionChangeDetail,
} from 'chat-list/utils/document-permission-events';

export interface DocumentPermissionSseProps {
  projectId: number;
  filePath: string;
  shareToken?: string;
}

/**
 * Enterprise only: subscribe to document thread SSE for permission.change (revoke / disable link).
 */
const DocumentPermissionSseEnter: React.FC<DocumentPermissionSseProps> = ({
  projectId,
  filePath,
  shareToken: shareTokenProp,
}) => {
  const { user } = useContext(UserContext);
  const userEmail = user?.email?.trim().toLowerCase() || '';

  useEffect(() => {
    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) return;

    const stream = openReconnectingEventSource({
      buildUrl: async () => {
        const token = await getToken();
        const shareToken = shareTokenProp || getDocumentSession()?.shareToken;
        const origin = SHEET_CHAT_SITE || window.location.origin;
        const qs = new URLSearchParams({
          projectId: String(projectId),
          filePath,
        });
        if (token) qs.set('token', token);
        if (shareToken) qs.set('shareToken', shareToken);
        return `${origin}/api/document/thread/events?${qs.toString()}`;
      },
      events: {
        'permission.change': (ev: MessageEvent) => {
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
        },
      },
    });

    return () => stream.close();
  }, [projectId, filePath, shareTokenProp, userEmail]);

  return null;
};

export default DocumentPermissionSseEnter;
