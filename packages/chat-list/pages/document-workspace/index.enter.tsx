import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Share2, Users } from 'lucide-react';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import { isHtmlWorkspacePath } from 'chat-list/utils/onlyoffice-editable';
import DocumentWorkspaceChat from 'chat-list/components/document-workspace-chat';
import { DocumentChatModeSwitch } from 'chat-list/components/document-chat-mode-gate';
import Header from 'chat-list/components/header';
import { useDocumentChatMode } from 'chat-list/hook/useDocumentChatMode';
import { decodeFileRef, getChatSpaBase } from 'chat-list/utils/document-url';
import { chatHomePath } from 'chat-list/utils/chat-project-path.enter';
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

const DocumentWorkspacePageEnter: React.FC = () => {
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
  const [shareOpen, setShareOpen] = useState(false);
  const { summary: notificationSummary } = useNotificationInbox({
    projectId: meta?.projectId ?? (Number.isFinite(projectId) ? projectId : undefined),
    type: 'document_share_request',
    enabled: meta?.accessRole === 'owner',
  });
  const sharePendingCount = notificationSummary.actionableCount;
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
        };
        const editors = data?.uniqueEditors ?? data?.onlineCount;
        if (typeof editors === 'number') {
          setOnlineCount(editors);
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
      canChat={meta.canChat !== false}
      canAgent={meta.canAgent !== false}
      canEdit={meta.canEdit}
      className="flex-1 min-h-0"
    />
  );

  const renderSidebarHeader = (sidebarToggle: React.ReactNode) => (
    <Header
      className="flex-shrink-0 rounded-none border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-black px-2 py-1.5"
      onBack={() => {
        navigate(chatHomePath(meta.projectId), { replace: true });
      }}
      rightActions={
        <div className="flex flex-row items-center gap-2 shrink-0">
          {meta.canEdit && isOwner && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 relative"
              title={
                sharePendingCount > 0
                  ? `文档分享（${sharePendingCount} 条待审批）`
                  : '文档分享'
              }
              onClick={() => setShareOpen(true)}
            >
              <Share2 className="h-4 w-4" />
              {sharePendingCount > 0 && (
                <span
                  className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-[9px] text-white flex items-center justify-center"
                  aria-hidden
                >
                  {sharePendingCount > 9 ? '9+' : sharePendingCount}
                </span>
              )}
            </Button>
          )}
          {meta.canEdit && resolvedMode && !showGate && meta.canChat !== false && (
            <DocumentChatModeSwitch
              mode={resolvedMode}
              onChange={setChatMode}
              className="scale-[0.92] origin-right"
            />
          )}
          {meta.canEdit && (
            <span
              className="inline-flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400"
              title="当前在线编辑人数（按账号去重）"
            >
              <Users className="h-3.5 w-3.5" />
              {onlineCount}
            </span>
          )}
          {sidebarToggle}
        </div>
      }
    >
      <span
        className="truncate text-sm font-medium text-gray-800 dark:text-slate-100 max-w-full"
        title={meta.name}
      >
        {meta.name}
      </span>
    </Header>
  );

  return (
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
      sidebar={workspaceChat}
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
  );
};

export default DocumentWorkspacePageEnter;
