import React, { useEffect, useMemo } from 'react';
import { ChatProvider } from 'chat-list/store/chatContext';
import ChatList from 'chat-list/components/chat-list';
import DocumentThreadSync from 'chat-list/components/document-thread-sync';
import { getDocumentAgentPlugins } from 'chat-list/plugins/document-agent';
import { getOoDocumentKind } from 'chat-list/utils/oo-document-kind';
import { setDocumentSession } from 'chat-list/utils/document-session';
import { DOCUMENT_AGENT_ACTION } from 'chat-list/plugins/document-agent/constants';
import { cn } from 'chat-list/lib/utils';

export interface DocumentWorkspaceChatProps {
  projectId: number;
  filePath: string;
  fileName: string;
  browserSessionId: string;
  onlineCount: number;
  className?: string;
}

/**
 * Document edit page chat: nested ChatProvider + frontend document agent (not server loop).
 */
const DocumentWorkspaceChat: React.FC<DocumentWorkspaceChatProps> = ({
  projectId,
  filePath,
  fileName,
  browserSessionId,
  onlineCount,
  className,
}) => {
  const docType = useMemo(() => getOoDocumentKind(filePath), [filePath]);
  const plugins = useMemo(() => getDocumentAgentPlugins(docType), [docType]);

  useEffect(() => {
    setDocumentSession({
      projectId,
      filePath,
      fileName,
      browserSessionId,
      onlineCount,
    });
    return () => setDocumentSession(null);
  }, [projectId, filePath, fileName, browserSessionId, onlineCount]);

  return (
    <ChatProvider
      key={`doc-chat-${docType}-${projectId}-${filePath}`}
      docType={docType}
      plugins={plugins}
    >
      <DocumentThreadSync
        projectId={projectId}
        filePath={filePath}
        browserSessionId={browserSessionId}
      />
      {onlineCount > 1 && (
        <p className="text-[11px] text-amber-700 dark:text-amber-200/90 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/60 dark:border-amber-900 px-3 py-2 shrink-0">
          多人同时在线：普通消息仅同步聊天；要让 AI 改文档请使用 @{DOCUMENT_AGENT_ACTION}。
        </p>
      )}
      <ChatList className={cn('flex-1 min-h-0 h-full overflow-hidden', className)} />
    </ChatProvider>
  );
};

export default DocumentWorkspaceChat;
