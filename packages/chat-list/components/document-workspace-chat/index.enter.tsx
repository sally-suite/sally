import React, { useLayoutEffect, useMemo } from 'react';
import { ChatProvider } from 'chat-list/store/chatContext';
import ChatList from 'chat-list/components/chat-list';
import DocumentThreadSync from 'chat-list/components/document-thread-sync';
import DocumentPermissionSseEnter from 'chat-list/components/document-permission-sse/index.enter';
import DocumentChatModeGate from 'chat-list/components/document-chat-mode-gate';
import { getOoDocumentKind } from 'chat-list/utils/oo-document-kind';
import { setDocumentSession } from 'chat-list/utils/document-session';
import DocumentChatNoticeBar from 'chat-list/components/document-chat-notice-bar';
import {
  type DocumentChatMode,
  shouldSyncDocumentThread,
} from 'chat-list/utils/document-collaboration';
import { cn } from 'chat-list/lib/utils';
import { useDocumentAgentPlugins } from 'chat-list/hook/useDocumentAgentPlugins.enter';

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
 * Enterprise document workspace chat (+ permission SSE).
 */
const DocumentWorkspaceChatEnter: React.FC<DocumentWorkspaceChatProps> = ({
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
  const { plugins, primaryAgent, agentMention, agentMentionHandle } = useDocumentAgentPlugins(docType);

  useLayoutEffect(() => {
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
      agentAction: primaryAgent?.action,
      agentDisplayName: primaryAgent?.name,
      agentMentionHandle: agentMentionHandle || undefined,
    });
    return () => setDocumentSession(null);
  }, [
    projectId,
    filePath,
    fileName,
    browserSessionId,
    onlineCount,
    resolvedMode,
    shareToken,
    canChat,
    canAgent,
    canEdit,
    primaryAgent?.action,
    primaryAgent?.name,
    agentMentionHandle,
  ]);

  if (waitingPresence) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <DocumentPermissionSseEnter projectId={projectId} filePath={filePath} />
        <div className="flex flex-1 min-h-0 items-center justify-center text-xs text-muted-foreground">
          正在连接协作状态…
        </div>
      </div>
    );
  }

  if (showGate) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <DocumentPermissionSseEnter projectId={projectId} filePath={filePath} />
        <DocumentChatModeGate
          onlineCount={onlineCount}
          onChoose={setChatMode}
          agentMention={agentMention}
          className="flex-1 min-h-0"
        />
      </div>
    );
  }

  if (!resolvedMode) {
    return <DocumentPermissionSseEnter projectId={projectId} filePath={filePath} />;
  }

  const syncThread = shouldSyncDocumentThread(resolvedMode) && canChat;
  const multiEditors = onlineCount > 1;

  if (!canChat) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <DocumentPermissionSseEnter projectId={projectId} filePath={filePath} />
        <div className="flex flex-1 min-h-0 items-center justify-center p-4 text-xs text-muted-foreground text-center">
          当前为只读访问，无法使用文档讨论。获批编辑权限后可参与聊天与 {agentMention}。
        </div>
      </div>
    );
  }

  return (
    <ChatProvider
      key={`doc-chat-${docType}-${projectId}-${filePath}-${resolvedMode}`}
      docType={docType}
      plugins={plugins}
    >
      <div className={cn('flex flex-col flex-1 min-h-0 h-full overflow-hidden', className)}>
        <DocumentPermissionSseEnter projectId={projectId} filePath={filePath} />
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
        <ChatList embedded className="flex-1 min-h-0 h-full overflow-hidden" />
      </div>
    </ChatProvider>
  );
};

export default DocumentWorkspaceChatEnter;
