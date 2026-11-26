import React, { useLayoutEffect, useMemo, useCallback, useState } from 'react';
import { ChatProvider } from 'chat-list/store/chatContext';
import ChatList from 'chat-list/components/chat-list';
import { useTranslation } from 'react-i18next';
import DocumentThreadSync from 'chat-list/components/document-thread-sync';
import {
  DocumentThreadPagingProvider,
  type DocumentThreadPagingValue,
} from 'chat-list/components/document-thread-sync/paging';
import {
  DOCUMENT_THREAD_INITIAL_TAIL,
  DOCUMENT_THREAD_OLDER_PAGE,
} from 'chat-list/config/document-thread-page';
import DocumentPermissionSseEnter from 'chat-list/components/document-permission-sse/index';
import DocumentChatModeGate from 'chat-list/components/document-chat-mode-gate';
import { getOoDocumentKind } from 'chat-list/utils/oo-document-kind';
import { setDocumentSession } from 'chat-list/utils/document-session';
import DocumentChatNoticeBar from 'chat-list/components/document-chat-notice-bar';
import DocumentRoomUnreadSync from 'chat-list/components/document-room-unread-sync/index';
import {
  type DocumentChatMode,
  shouldSyncDocumentThread,
} from 'chat-list/utils/document-collaboration';
import { cn } from 'chat-list/lib/utils';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context';
import { useDocumentAgentPlugins } from 'chat-list/hook/useDocumentAgentPlugins';
import {
  SidebarSubpageProvider,
  useSidebarSubpage,
} from 'chat-list/store/sidebar-subpage';
import PromptManager from 'chat-list/pages/prompt-manage';
import SkillManage from 'chat-list/pages/skill-manage';
import SkillStorePage from 'chat-list/pages/skill-store';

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
  const { t } = useTranslation('base');
  const docType = useMemo(() => getOoDocumentKind(filePath), [filePath]);
  const { plugins, primaryAgent, agentMention, agentMentionHandle, agentDisplayName } =
    useDocumentAgentPlugins(docType);
  const roomCollab = useDocumentRoomCollab();
  const [threadPaging, setThreadPaging] = useState<DocumentThreadPagingValue | null>(null);
  const onThreadHistoryReady = useCallback(
    (baselineMessageIds: string[]) => {
      roomCollab?.noteThreadHydrated(baselineMessageIds);
    },
    [roomCollab?.noteThreadHydrated],
  );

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
      agentDisplayName: primaryAgent?.name || agentDisplayName,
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
    agentDisplayName,
    agentMentionHandle,
  ]);

  if (waitingPresence) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <DocumentPermissionSseEnter
          projectId={projectId}
          filePath={filePath}
          shareToken={shareToken}
        />
        <div className="flex flex-1 min-h-0 items-center justify-center text-xs text-muted-foreground">
          {t('enterprise.connecting_presence')}
        </div>
      </div>
    );
  }

  if (showGate) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <DocumentPermissionSseEnter
          projectId={projectId}
          filePath={filePath}
          shareToken={shareToken}
        />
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
    return (
      <DocumentPermissionSseEnter
        projectId={projectId}
        filePath={filePath}
        shareToken={shareToken}
      />
    );
  }

  const syncThread = shouldSyncDocumentThread(resolvedMode) && canChat;
  const multiEditors = onlineCount > 1;

  if (!canChat) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <DocumentPermissionSseEnter
          projectId={projectId}
          filePath={filePath}
          shareToken={shareToken}
        />
        <div className="flex flex-1 min-h-0 items-center justify-center p-4 text-xs text-muted-foreground text-center">
          {t('enterprise.readonly_chat_hint', { agent: agentMention })}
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
      <SidebarSubpageProvider>
      <DocumentThreadPagingProvider value={threadPaging}>
        <div className={cn('relative flex flex-col flex-1 min-h-0 h-full overflow-hidden', className)}>
          <DocumentPermissionSseEnter
            projectId={projectId}
            filePath={filePath}
            shareToken={shareToken}
          />
          {syncThread && (
            <DocumentThreadSync
              projectId={projectId}
              filePath={filePath}
              shareToken={shareToken}
              browserSessionId={browserSessionId}
              onThreadHistoryReady={onThreadHistoryReady}
              initialHistoryTail={DOCUMENT_THREAD_INITIAL_TAIL}
              olderPageSize={DOCUMENT_THREAD_OLDER_PAGE}
              onPagingChange={setThreadPaging}
            />
          )}
          <DocumentRoomUnreadSync />
          {resolvedMode === 'solo' && multiEditors && (
            <DocumentChatNoticeBar noticeId="doc-collab-strip" variant="slate">
              {t('enterprise.ai_only_hint')}
            </DocumentChatNoticeBar>
          )}
          {resolvedMode === 'room' && multiEditors && (
            <DocumentChatNoticeBar noticeId="doc-collab-strip" variant="amber">
              {t('enterprise.collab_hint', { agent: agentMention })}
            </DocumentChatNoticeBar>
          )}
          <ChatList embedded className="flex-1 min-h-0 h-full overflow-hidden" />
          <SidebarSubpageOverlay />
        </div>
      </DocumentThreadPagingProvider>
      </SidebarSubpageProvider>
    </ChatProvider>
  );
};

/**
 * Management pages (prompt / skill) rendered inside the sidebar while a
 * document workspace is open. Rendered inside ChatProvider so useChatState()
 * docType is the real document kind (doc/sheet/slide), not 'chat'. The
 * OnlyOffice editor stays mounted the whole time.
 */
function SidebarSubpageOverlay() {
  const { subpage, closeSubpage } = useSidebarSubpage();
  if (!subpage) return null;
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-white dark:bg-black overflow-hidden">
      {subpage === 'prompt-manage' && (
        <PromptManager embedded onBack={closeSubpage} />
      )}
      {subpage === 'skill-manage' && (
        <SkillManage embedded onBack={closeSubpage} />
      )}
      {subpage === 'skill-store' && (
        <SkillStorePage embedded onBack={closeSubpage} />
      )}
    </div>
  );
}

export default DocumentWorkspaceChatEnter;
