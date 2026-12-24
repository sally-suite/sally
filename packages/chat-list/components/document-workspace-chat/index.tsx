import React, { useEffect, useMemo } from 'react';
import { ChatProvider } from 'chat-list/store/chatContext';
import ChatList from 'chat-list/components/chat-list';
import DocumentThreadSync from 'chat-list/components/document-thread-sync';
import DocumentChatModeGate from 'chat-list/components/document-chat-mode-gate';
import { getDocumentAgentPlugins } from 'chat-list/plugins/document-agent';
import { getOoDocumentKind } from 'chat-list/utils/oo-document-kind';
import { setDocumentSession } from 'chat-list/utils/document-session';
import { formatAgentMentionForPlugin } from 'chat-list/utils/agent-mention';
import DocumentChatNoticeBar from 'chat-list/components/document-chat-notice-bar';
import {
  type DocumentChatMode,
  shouldSyncDocumentThread,
} from 'chat-list/utils/document-collaboration';
import { cn } from 'chat-list/lib/utils';

export interface DocumentWorkspaceChatProps {
  projectId: number;
  filePath: string;
  fileName: string;
  browserSessionId: string;
  onlineCount: number;
  setChatMode: (mode: DocumentChatMode) => void;
  resolvedMode: DocumentChatMode | null;
  waitingPresence: boolean;
  showGate: boolean;
  shareToken?: string;
  canChat?: boolean;
  canAgent?: boolean;
  canEdit?: boolean;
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
  setChatMode,
  resolvedMode,
  waitingPresence,
  showGate,
  shareToken,
  canChat = true,
  canAgent = true,
  canEdit = true,
  className,
}) => {
  const docType = useMemo(() => getOoDocumentKind(filePath), [filePath]);
  const plugins = useMemo(() => getDocumentAgentPlugins(docType), [docType]);
  const agentMention = useMemo(
    () => formatAgentMentionForPlugin(plugins[0] || { action: 'sally', name: 'Assistant' } as any),
    [plugins],
  );

  useEffect(() => {
    if (!resolvedMode) {
      setDocumentSession(null);
      return;
    }
    setDocumentSession({
      projectId,
      filePath,
      fileName,
      browserSessionId,
      chatMode: resolvedMode,
      onlineCount,
      shareToken,
      canChat,
      canAgent,
      canEdit,
    });
    return () => setDocumentSession(null);
  }, [projectId, filePath, fileName, browserSessionId, onlineCount, resolvedMode, shareToken, canChat, canAgent, canEdit]);

  if (waitingPresence) {
    return (
      <div
        className={cn(
          'flex flex-1 min-h-0 items-center justify-center text-xs text-muted-foreground',
          className,
        )}
      >
        正在连接协作状态…
      </div>
    );
  }

  if (showGate) {
    return (
      <DocumentChatModeGate
        onlineCount={onlineCount}
        onChoose={setChatMode}
        className={className}
      />
    );
  }

  if (!resolvedMode) {
    return null;
  }

  const syncThread = shouldSyncDocumentThread(resolvedMode) && canChat;
  const multiEditors = onlineCount > 1;

  if (!canChat) {
    return (
      <div
        className={cn(
          'flex flex-1 min-h-0 items-center justify-center p-4 text-xs text-muted-foreground text-center',
          className,
        )}
      >
        当前为只读访问，无法使用文档讨论。获批编辑权限后可参与聊天与 {agentMention}。
      </div>
    );
  }

  return (
    <ChatProvider
      key={`doc-chat-${docType}-${projectId}-${filePath}-${resolvedMode}`}
      docType={docType}
      plugins={plugins}
    >
      {syncThread && (
        <DocumentThreadSync
          projectId={projectId}
          filePath={filePath}
          browserSessionId={browserSessionId}
        />
      )}
      {resolvedMode === 'solo' && multiEditors && (
        <DocumentChatNoticeBar noticeId="doc-collab-strip" variant="slate">
          仅与 AI：对话不同步给他人；文档仍与他人实时协同，改稿时请注意段落冲突。
        </DocumentChatNoticeBar>
      )}
      {resolvedMode === 'room' && multiEditors && (
        <DocumentChatNoticeBar noticeId="doc-collab-strip" variant="amber">
          协作沟通：聊天按规则同步；要让 AI 改文档请使用 {agentMention}。
        </DocumentChatNoticeBar>
      )}
      <ChatList className={cn('flex-1 min-h-0 h-full overflow-hidden', className)} />
    </ChatProvider>
  );
};

export default DocumentWorkspaceChat;
