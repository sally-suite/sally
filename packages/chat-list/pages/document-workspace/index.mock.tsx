/**
 * MOCK 专用（webpack 在 MOCK=true 时优先于 index.enter.tsx）。
 * 企业文档工作区 + PPT 侧栏 Slide API 测试。生产 build 不会打包此文件。
 */
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FlaskConical } from 'lucide-react';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import { isHtmlWorkspacePath } from 'chat-list/utils/onlyoffice-editable';
import DocumentWorkspaceChat from 'chat-list/components/document-workspace-chat';
import { DocumentRoomCollabProvider } from 'chat-list/components/document-room-collab/context.enter';
import type { DocumentPresenceEditor } from 'chat-list/utils/document-human-mention.enter';
import { UserContext } from 'chat-list/store/userContext';
import { DocumentWorkspaceModeSwitch } from 'chat-list/components/document-workspace-chrome/mode-switch.enter';
import { DocumentWorkspaceShareButton } from 'chat-list/components/document-workspace-chrome/share-button';
import { useDocumentChatMode } from 'chat-list/hook/useDocumentChatMode';
import { decodeFileRef, getChatSpaBase } from 'chat-list/utils/document-url';
import { chatHomePath } from 'chat-list/utils/chat-project-path.enter';
import { leaveDocumentWorkspace } from 'chat-list/utils/document-workspace-exit.enter';
import {
  DOCUMENT_PERMISSION_CHANGE,
  type DocumentPermissionChangeDetail,
} from 'chat-list/utils/document-permission-events.enter';
import api from '@api/index';
import { useNotificationInbox } from 'chat-list/hook/useNotificationInbox.enter';
import userApi from '@api/user';
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index.enter';
import DocumentWorkspaceSplitLayout from 'chat-list/components/document-workspace-split/index.enter';
import { Button } from 'chat-list/components/ui/button';
import { DocumentWorkspaceChromeProvider } from 'chat-list/components/document-workspace-chrome/context';
import { DocumentWorkspaceGateHeader } from 'chat-list/components/document-workspace-chrome/gate-header';
import DocumentWorkspaceSlideApiTest from 'chat-list/components/document-workspace-slide-api-test/index.mock';
import DocumentWorkspaceSheetApiTest from 'chat-list/components/document-workspace-sheet-api-test/index.mock';
import { getOoDocumentKind } from 'chat-list/utils/oo-document-kind';

export type DocumentWorkspaceSidebarPanel = 'chat' | 'slide-api' | 'sheet-api';

export interface DocumentWorkspacePageEnterProps {
  initialSidebarPanel?: DocumentWorkspaceSidebarPanel;
}

interface ResolveResult {
  projectId: number;
  filePath: string;
  name: string;
  canView: boolean;
  canEdit: boolean;
  canChat?: boolean;
  canAgent?: boolean;
  shareToken?: string;
  accessRole?: string;
  guestAccess?: string;
  permissionEpoch?: number;
}

const DocumentWorkspacePageEnter: React.FC<DocumentWorkspacePageEnterProps> = ({
  initialSidebarPanel = 'chat',
}) => {
  const navigate = useNavigate();
  const { projectId: projectIdParam, fileRef = '', token: shareTokenParam } = useParams<{
    projectId?: string;
    fileRef?: string;
    token?: string;
  }>();
  const shareToken = shareTokenParam?.trim() || undefined;
  const projectId = Number(projectIdParam);
  const filePath = useMemo(
    () => (shareToken ? '' : decodeFileRef(fileRef)),
    [fileRef, shareToken],
  );

  const [meta, setMeta] = useState<ResolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState(0);
  const [presenceSessionCount, setPresenceSessionCount] = useState(0);
  const [presenceEditors, setPresenceEditors] = useState<DocumentPresenceEditor[]>([]);
  const [offlineMembers, setOfflineMembers] = useState<DocumentPresenceEditor[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const { user } = useContext(UserContext);
  const { summary: notificationSummary } = useNotificationInbox({
    projectId: meta?.projectId ?? (Number.isFinite(projectId) ? projectId : undefined),
    type: 'document_share_request',
    enabled: meta?.accessRole === 'owner',
  });
  const sharePendingCount = notificationSummary.actionableCount;
  const [sidebarPanel, setSidebarPanel] = useState<DocumentWorkspaceSidebarPanel>(initialSidebarPanel);
  const sessionIdRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `doc-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  const syncProjectContext = useCallback(async (pid: number) => {
    try {
      const list = await userApi.getProjects(null);
      const projects = Array.isArray(list) ? list : [];
      const match = projects.find((p) => p.id === pid);
      const payload = match || { id: pid, name: `Project ${pid}` };
      localStorage.setItem('current_project', JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent('project_changed', { detail: payload }));
    } catch {
      localStorage.setItem('current_project', JSON.stringify({ id: pid }));
    }
  }, []);

  const loadResolve = useCallback(async (): Promise<ResolveResult | null> => {
    if (shareToken) {
      return (await api.documentResolve({ shareToken })) as ResolveResult;
    }
    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) {
      throw new Error('无效的文档链接');
    }
    return (await api.documentResolve({ projectId, filePath })) as ResolveResult;
  }, [projectId, filePath, shareToken]);

  const postPresence = useCallback(
    async (
      action: 'join' | 'leave' | 'heartbeat',
      ctx?: { projectId: number; filePath: string; shareToken?: string },
    ) => {
      const pid = ctx?.projectId ?? meta?.projectId ?? projectId;
      const fp = ctx?.filePath ?? meta?.filePath ?? filePath;
      const st = ctx?.shareToken ?? shareToken ?? meta?.shareToken;
      if (!Number.isFinite(pid) || !fp) return;
      try {
        const data = (await api.documentPresence({
          projectId: pid,
          filePath: fp,
          sessionId: sessionIdRef.current,
          action,
          ...(st ? { shareToken: st } : {}),
        })) as {
          onlineCount?: number;
          uniqueEditors?: number;
          sessionCount?: number;
          state?: 'IDLE' | 'ONLINE_EDITING';
          editors?: DocumentPresenceEditor[];
        };
        const editors = data?.uniqueEditors ?? data?.onlineCount;
        if (typeof editors === 'number') {
          setOnlineCount(editors);
        }
        if (typeof data?.sessionCount === 'number') {
          setPresenceSessionCount(data.sessionCount);
        }
        if (Array.isArray(data?.editors)) {
          setPresenceEditors(data.editors);
        }
        return data;
      } catch {
        // non-fatal
      }
    },
    [projectId, filePath, meta, shareToken],
  );

  useEffect(() => {
    if (!shareToken && (!Number.isFinite(projectId) || projectId < 0 || !filePath)) {
      setError('无效的文档链接');
      return;
    }
    if (shareToken && !shareToken.trim()) {
      setError('无效的分享链接');
      return;
    }

    let cancelled = false;
    (async () => {
      setError(null);
      setPermissionNotice(null);
      try {
        const data = await loadResolve();
        if (!data?.filePath) {
          throw new Error('无法解析文件');
        }
        if (cancelled) return;
        if (
          shareToken &&
          isHtmlWorkspacePath(data.filePath || data.name)
        ) {
          navigate(`/share/d/${encodeURIComponent(shareToken)}`, { replace: true });
          return;
        }
        setMeta(data);
        if (!shareToken && data.guestAccess !== 'guest_edit') {
          await syncProjectContext(data.projectId);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : '加载失败');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectId, filePath, shareToken, syncProjectContext, loadResolve, navigate]);

  useEffect(() => {
    const onPermission = (ev: Event) => {
      const detail = (ev as CustomEvent<DocumentPermissionChangeDetail>).detail;
      if (!detail?.filePath) return;
      const current = meta;
      if (
        current &&
        detail.projectId === current.projectId &&
        detail.filePath === current.filePath
      ) {
        if (detail.reason === 'guest_revoked') {
          setPermissionNotice('编辑权限已被撤销，已切换为只读或关闭访问。');
        } else if (detail.reason === 'link_disabled') {
          setPermissionNotice('分享链接已关闭。');
        }
      }
      void (async () => {
        try {
          const data = await loadResolve();
          if (data?.filePath) setMeta(data);
        } catch (e: unknown) {
          setError(e instanceof Error ? e.message : '权限已变更，请刷新页面');
        }
      })();
    };
    window.addEventListener(DOCUMENT_PERMISSION_CHANGE, onPermission);
    return () => window.removeEventListener(DOCUMENT_PERMISSION_CHANGE, onPermission);
  }, [meta, loadResolve]);

  // Load the offline mention roster (project members + approved share guests),
  // same as index.enter.tsx. Refreshed occasionally so new members show up.
  const rosterReady = Boolean(meta && meta.canChat !== false);
  useEffect(() => {
    if (!rosterReady) return;
    let cancelled = false;
    const load = async () => {
      try {
        const pid = meta?.projectId ?? projectId;
        const fp = meta?.filePath ?? filePath;
        const st = shareToken || meta?.shareToken;
        if (!Number.isFinite(pid) || !fp) return;
        const data = (await api.documentMentionRoster({
          projectId: pid,
          filePath: fp,
          ...(st ? { shareToken: st } : {}),
        })) as { members?: { email: string; online: boolean }[] };
        if (cancelled) return;
        const members = Array.isArray(data?.members) ? data.members : [];
        setOfflineMembers(
          members.filter((m) => !m.online && m.email).map((m) => ({ email: m.email })),
        );
      } catch {
        // roster is best-effort; mention parsing falls back to online editors
      }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [meta, projectId, filePath, shareToken, rosterReady]);

  useEffect(() => {
    if (!meta?.canEdit) return;
    void postPresence('join', {
      projectId: meta.projectId,
      filePath: meta.filePath,
      shareToken: shareToken || meta.shareToken,
    });
  }, [meta, shareToken, postPresence]);

  useEffect(() => {
    if (!meta?.canEdit) return undefined;
    const interval = window.setInterval(() => {
      void postPresence('heartbeat', {
        projectId: meta.projectId,
        filePath: meta.filePath,
        shareToken: shareToken || meta.shareToken,
      });
    }, 20_000);

    const onLeave = () => {
      const body = JSON.stringify({
        projectId: meta?.projectId ?? projectId,
        filePath: meta?.filePath ?? filePath,
        sessionId: sessionIdRef.current,
        action: 'leave',
        ...(shareToken || meta?.shareToken
          ? { shareToken: shareToken || meta?.shareToken }
          : {}),
      });
      const url = `${window.location.origin}/api/document/presence`;
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: 'application/json' });
        navigator.sendBeacon(url, blob);
      } else {
        void fetch(url, {
          method: 'POST',
          body,
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          credentials: 'include',
        });
      }
    };

    window.addEventListener('pagehide', onLeave);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', onLeave);
      void postPresence('leave', {
        projectId: meta.projectId,
        filePath: meta.filePath,
        shareToken: shareToken || meta.shareToken,
      });
    };
  }, [meta, shareToken, postPresence, projectId, filePath]);

  const resolvedHomeProjectId =
    meta?.projectId ?? (Number.isFinite(projectId) && projectId >= 0 ? projectId : 0);
  const chatHomeHash = `${getChatSpaBase()}#${chatHomePath(resolvedHomeProjectId)}`;
  const isOwner = meta?.accessRole === 'owner';
  const backUrl = shareToken
    ? `${getChatSpaBase()}#/share/d/${encodeURIComponent(shareToken)}`
    : chatHomeHash;
  const {
    setChatMode,
    resolvedMode,
    waitingPresence,
    showGate,
  } = useDocumentChatMode(onlineCount);

  const docKind = meta ? getOoDocumentKind(meta.filePath || meta.name) : null;
  const slideApiSidebarEnabled = docKind === 'slide';
  const sheetApiSidebarEnabled = docKind === 'sheet';

  useEffect(() => {
    if (!slideApiSidebarEnabled && sidebarPanel === 'slide-api') {
      setSidebarPanel('chat');
    }
    if (!sheetApiSidebarEnabled && sidebarPanel === 'sheet-api') {
      setSidebarPanel('chat');
    }
  }, [slideApiSidebarEnabled, sheetApiSidebarEnabled, sidebarPanel]);

  if (error) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-red-500">{error}</p>
        <Link to="/" className="text-primary underline text-sm">返回项目聊天</Link>
      </div>
    );
  }

  if (!meta) {
    return (
      <div className="h-screen flex items-center justify-center text-gray-500">
        正在打开文档…
      </div>
    );
  }

  if (!meta.canView) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-gray-700 dark:text-slate-200">
          {permissionNotice || '链接已关闭或您无权查看此文档。'}
        </p>
        <a href={backUrl} className="text-primary underline text-sm">返回</a>
      </div>
    );
  }

  const editorShareToken = shareToken || meta.shareToken;
  const ooMode = meta.canEdit ? 'edit' : 'view';
  const canChat = meta.canChat !== false;
  const useIntegratedChatHeader =
    canChat && Boolean(resolvedMode) && !waitingPresence && !showGate && sidebarPanel === 'chat';

  const shareControl =
    meta.canEdit && isOwner ? (
      <DocumentWorkspaceShareButton
        pendingCount={sharePendingCount}
        onClick={() => setShareOpen(true)}
      />
    ) : null;

  const modeSwitch =
    resolvedMode && !showGate && canChat ? (
      <DocumentWorkspaceModeSwitch
        mode={resolvedMode}
        onChange={setChatMode}
        onlineCount={meta.canEdit ? onlineCount : undefined}
      />
    ) : null;

  const apiTestPanel: 'slide-api' | 'sheet-api' | null = slideApiSidebarEnabled
    ? 'slide-api'
    : sheetApiSidebarEnabled
      ? 'sheet-api'
      : null;
  const chromeTrailing = apiTestPanel ? (
    <Button
      type="button"
      variant={sidebarPanel === apiTestPanel ? 'secondary' : 'ghost'}
      size="sm"
      className="h-8 text-xs gap-1"
      title={sidebarPanel === apiTestPanel ? '切回文档聊天侧栏' : apiTestPanel === 'slide-api' ? 'Slide API 测试侧栏（mock）' : 'Sheet API 测试侧栏（mock）'}
      onClick={() => setSidebarPanel((p) => (p === apiTestPanel ? 'chat' : apiTestPanel))}
    >
      <FlaskConical className="h-3.5 w-3.5" />
      {sidebarPanel === apiTestPanel ? '聊天' : 'API 测试'}
    </Button>
  ) : null;

  const chromeValue = {
    onBack: () => {
      leaveDocumentWorkspace(meta.projectId, navigate);
    },
    modeSwitch,
    shareControl,
    trailing: chromeTrailing,
  };

  const workspaceChat = (
    <DocumentWorkspaceChat
      projectId={meta.projectId}
      filePath={meta.filePath}
      fileName={meta.name}
      browserSessionId={sessionIdRef.current}
      onlineCount={onlineCount}
      setChatMode={setChatMode}
      resolvedMode={resolvedMode}
      waitingPresence={waitingPresence}
      showGate={showGate}
      shareToken={editorShareToken}
      canChat={canChat}
      canAgent={meta.canAgent !== false}
      canEdit={meta.canEdit}
      className="flex-1 min-h-0"
    />
  );

  const renderSidebarHeader = () => {
    if (useIntegratedChatHeader) {
      return null;
    }
    return <DocumentWorkspaceGateHeader />;
  };

  const sidebarContent =
    slideApiSidebarEnabled && sidebarPanel === 'slide-api' ? (
      <DocumentWorkspaceSlideApiTest
        projectId={meta.projectId}
        filePath={meta.filePath}
        fileName={meta.name}
        browserSessionId={sessionIdRef.current}
        canEdit={meta.canEdit}
        shareToken={editorShareToken}
        onBackToChat={() => setSidebarPanel('chat')}
        className="h-full"
      />
    ) : sheetApiSidebarEnabled && sidebarPanel === 'sheet-api' ? (
      <DocumentWorkspaceSheetApiTest
        projectId={meta.projectId}
        filePath={meta.filePath}
        fileName={meta.name}
        browserSessionId={sessionIdRef.current}
        canEdit={meta.canEdit}
        shareToken={editorShareToken}
        onBackToChat={() => setSidebarPanel('chat')}
        className="h-full"
      />
    ) : (
      workspaceChat
    );

  return (
    <DocumentRoomCollabProvider
      projectId={meta.projectId}
      filePath={meta.filePath}
      browserSessionId={sessionIdRef.current}
      userEmail={user?.email || ''}
      onlineCount={onlineCount}
      presenceSessionCount={presenceSessionCount}
      chatMode={resolvedMode}
      canChat={canChat}
      presenceEditors={presenceEditors}
      offlineMembers={offlineMembers}
    >
      <DocumentWorkspaceChromeProvider value={chromeValue}>
        <DocumentWorkspaceSplitLayout
          permissionNotice={permissionNotice}
          editor={
            <OnlyOfficeEditor
              className="h-full w-full"
              projectId={meta.projectId}
              filePath={meta.filePath}
              mode={ooMode}
              shareToken={editorShareToken}
            />
          }
          renderSidebarHeader={renderSidebarHeader}
          sidebar={sidebarContent}
          footer={
            isOwner ? (
              <DocumentShareSettingsEnter
                open={shareOpen}
                onOpenChange={setShareOpen}
                projectId={meta.projectId}
                filePath={meta.filePath}
                fileName={meta.name}
                isOwner={isOwner}
              />
            ) : null
          }
        />
      </DocumentWorkspaceChromeProvider>
    </DocumentRoomCollabProvider>
  );
};

export default DocumentWorkspacePageEnter;
