/**
 * OnlyOffice 插件协作模式面板（供 only-chat/doc-chat 的 collab.html 薄入口渲染）。
 *
 * 与主应用文档协作侧边栏共用同一套组件链：
 *   UserProvider（完整鉴权）→ presence（在线人数）→ DocumentRoomCollabProvider
 *   → DocumentWorkspaceChatEnter（消息列表/输入框/轮询/未读，docx/xlsx/pptx 通用，
 *     docType 由 filePath 扩展名推断，Excel/PowerPoint 自动获得对应文档上下文）。
 *
 * Router 用 MemoryRouter：面板是独立 iframe 页面，不依赖浏览器 URL，
 * 且组件链内部的 react-router hook 全部从本包解析（单实例，无 Context 隔离问题）。
 */

import React, { useEffect, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';

import { UserProvider, UserContext } from 'chat-list/store/userContext';
import { SiteConfigProvider } from 'chat-list/store/siteConfig';
import { ChatProvider } from 'chat-list/store/chatContext';
import { ThemeProvider } from 'chat-list/components/theme-provider';
import { TooltipProvider } from 'chat-list/components/ui/tooltip';
import { AlertProvider } from 'chat-list/components/ui/use-alert';
import { Toaster } from 'chat-list/components/ui/toaster';
import { DocumentRoomCollabProvider } from 'chat-list/components/document-room-collab/context';
import DocumentWorkspaceChatEnter from 'chat-list/components/document-workspace-chat';
import { useDocumentAgentPlugins } from 'chat-list/hook/useDocumentAgentPlugins';
import { getOoDocumentKind } from 'chat-list/utils/oo-document-kind';
import i18n from 'chat-list/locales/i18n';
import type { DocumentPresenceEditor } from 'chat-list/utils/document-human-mention';
import { useTranslation } from 'react-i18next';

export interface CollabPanelOptions {
  projectId: number;
  filePath: string;
  shareToken?: string;
  lang?: string;
}

/** 面板内会话 id：presence join/leave 与 browserSessionId 用（刷新后保持）。 */
function getSessionId(): string {
  try {
    const existing = sessionStorage.getItem('sally-collab-session');
    if (existing) return existing;
    const created = `p-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    sessionStorage.setItem('sally-collab-session', created);
    return created;
  } catch (e) {
    return `p-${Date.now()}-fallback`;
  }
}

async function presenceCall(
  action: 'join' | 'heartbeat' | 'leave',
  projectId: number,
  filePath: string,
  sessionId: string,
  shareToken?: string
): Promise<{ editors: DocumentPresenceEditor[]; sessionCount: number }> {
  const body: Record<string, unknown> = { projectId, filePath, sessionId, action };
  if (shareToken) body.shareToken = shareToken;
  const res = await fetch('/api/document/presence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`presence ${res.status}`);
  const json = await res.json().catch(() => null);
  const data = json?.data || {};
  const editors: DocumentPresenceEditor[] = Array.isArray(data.members)
    ? data.members
    : Array.isArray(data.editors)
      ? data.editors
      : [];
  return { editors, sessionCount: Number(data.sessionCount || editors.length || 0) };
}

/** 等待 UserProvider 完成鉴权后渲染（需要 user.email 驱动 room 协作）。 */
const CollabInner: React.FC<CollabPanelOptions> = (props) => {
  const { t } = useTranslation('doc');
  const user = React.useContext(UserContext)?.user;
  const userEmail: string = user?.email || '';
  const isAuthenticated = !!user?.isAuthenticated;
  const sessionId = React.useMemo(() => getSessionId(), []);

  const [editors, setEditors] = useState<DocumentPresenceEditor[]>([]);
  const [sessionCount, setSessionCount] = useState(0);
  const [presenceError, setPresenceError] = useState<string>('');

  const docType = React.useMemo(() => getOoDocumentKind(props.filePath), [props.filePath]);
  const { plugins } = useDocumentAgentPlugins(docType);

  // presence join + 15s heartbeat + leave
  useEffect(() => {
    let stopped = false;
    const run = async (action: 'join' | 'heartbeat') => {
      try {
        const res = await presenceCall(
          action,
          props.projectId,
          props.filePath,
          sessionId,
          props.shareToken
        );
        if (!stopped) {
          setEditors(res.editors);
          setSessionCount(res.sessionCount);
          setPresenceError('');
        }
      } catch (e: any) {
        if (!stopped && action === 'join') setPresenceError(String(e?.message || e));
      }
    };
    void run('join');
    const timer = window.setInterval(() => void run('heartbeat'), 15000);
    const onUnload = () => {
      try {
        void presenceCall('leave', props.projectId, props.filePath, sessionId, props.shareToken);
      } catch (e) {
        /* ignore */
      }
    };
    window.addEventListener('pagehide', onUnload);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onUnload);
      void presenceCall('leave', props.projectId, props.filePath, sessionId, props.shareToken).catch(
        () => undefined
      );
    };
  }, []);

  if (!isAuthenticated) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-6 text-sm text-muted-foreground text-center">
        {t('collab_not_authenticated')}
      </div>
    );
  }

  const onlineCount = Math.max(editors.length, 1);
  const fileName = props.filePath.split('/').pop() || props.filePath;

  return (
    <ChatProvider key={i18n.resolvedLanguage} docType={docType} plugins={plugins}>
      <DocumentRoomCollabProvider
        projectId={props.projectId}
        filePath={props.filePath}
        browserSessionId={sessionId}
        userEmail={userEmail}
        onlineCount={onlineCount}
        presenceSessionCount={sessionCount}
        chatMode="room"
        canChat
        presenceEditors={editors}
      >
        <DocumentWorkspaceChatEnter
          projectId={props.projectId}
          filePath={props.filePath}
          fileName={fileName}
          browserSessionId={sessionId}
          onlineCount={onlineCount}
          resolvedMode="room"
          setChatMode={() => undefined}
          waitingPresence={false}
          showGate={false}
          canChat
          canAgent={false}
          canEdit
        />
        {presenceError ? (
          <div className="fixed bottom-2 left-2 right-2 rounded bg-red-50 px-3 py-1.5 text-xs text-red-600">
            {t('collab_presence_error')}: {presenceError}
          </div>
        ) : null}
      </DocumentRoomCollabProvider>
    </ChatProvider>
  );
};

export const CollabPanel: React.FC<CollabPanelOptions> = (props) => {
  const { t } = useTranslation('doc');
  // 面板语言跟随 docContext 传入的 lang
  useEffect(() => {
    if (props.lang) {
      try {
        i18n.changeLanguage(props.lang);
      } catch (e) {
        /* ignore */
      }
    }
  }, [props.lang]);

  if (!Number.isFinite(props.projectId) || !props.filePath) {
    return (
      <div className="flex h-screen items-center justify-center p-6 text-sm text-muted-foreground text-center">
        {t('collab_context_missing')}
      </div>
    );
  }

  return (
    // Provider 链与主应用 Main 组件保持一致（siteConfig/theme/tooltip/alert/user/chat）
    <SiteConfigProvider>
      <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
        <TooltipProvider>
          <AlertProvider>
            <UserProvider>
              <MemoryRouter>
                <CollabInner {...props} />
              </MemoryRouter>
              <Toaster />
            </UserProvider>
          </AlertProvider>
        </TooltipProvider>
      </ThemeProvider>
    </SiteConfigProvider>
  );
};

export default CollabPanel;
