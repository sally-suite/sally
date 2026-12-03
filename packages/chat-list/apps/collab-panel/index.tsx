/**
 * OnlyOffice collab panel (thin entry for collab.html in only-chat / doc-chat).
 *
 * Same stack as the main document workspace sidebar:
 *   UserProvider → presence → DocumentRoomCollabProvider → DocumentWorkspaceChatEnter
 *   (docx/xlsx/pptx; docType from filePath extension).
 *
 * MemoryRouter: standalone iframe, single react-router instance (no context isolation).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useDocumentChatMode } from 'chat-list/hook/useDocumentChatMode';
import { useNotificationInbox } from 'chat-list/hook/useNotificationInbox';
import { getOoDocumentKind } from 'chat-list/utils/oo-document-kind';
import api from 'chat-list/api/index';
import i18n from 'chat-list/locales/i18n';
import type { DocumentPresenceEditor } from 'chat-list/utils/document-human-mention';
import { useTranslation } from 'react-i18next';
import {
  DocumentWorkspaceChromeProvider,
} from 'chat-list/components/document-workspace-chrome/context';
import { DocumentWorkspaceGateHeader } from 'chat-list/components/document-workspace-chrome/gate-header';
import { DocumentWorkspaceModeSwitch } from 'chat-list/components/document-workspace-chrome/mode-switch';
import { DocumentWorkspaceShareButton } from 'chat-list/components/document-workspace-chrome/share-button';
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index';

interface DocumentResolveMeta {
  projectId: number;
  filePath: string;
  name: string;
  canView?: boolean;
  canEdit?: boolean;
  canChat?: boolean;
  canAgent?: boolean;
  shareToken?: string;
  accessRole?: string;
}

/** Close the OnlyOffice plugin side panel (PluginWindow; URL includes windowID). */
function closePluginCollabPanel(): void {
  const Asc: any = (window as any).Asc;
  const wid = new URLSearchParams(window.location.search).get('windowID');
  try {
    if (wid && Asc?.plugin) Asc.plugin.executeMethod('CloseWindow', [wid]);
  } catch {
    /* ignore */
  }
  try {
    Asc?.plugin?.executeCommand('close', '');
  } catch {
    /* ignore */
  }
}

export interface CollabPanelOptions {
  projectId: number;
  filePath: string;
  shareToken?: string;
  lang?: string;
}

/** Panel session id for presence and browserSessionId (persists across refresh). */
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
  // Same api client as document-workspace (Bearer token) for consistent auth/room checks.
  const data = (await api.documentPresence({
    projectId,
    filePath,
    sessionId,
    action,
    ...(shareToken ? { shareToken } : {}),
  })) as {
    sessionCount?: number;
    editors?: DocumentPresenceEditor[];
  };
  const editors: DocumentPresenceEditor[] = Array.isArray(data?.editors) ? data.editors : [];
  return { editors, sessionCount: Number(data?.sessionCount || editors.length || 0) };
}

/** Render after UserProvider auth (user.email drives room collab). */
const CollabInner: React.FC<CollabPanelOptions> = (props) => {
  const { t } = useTranslation('doc');
  const user = React.useContext(UserContext)?.user;
  const userEmail: string = user?.email || '';
  const isAuthenticated = !!user?.isAuthenticated;
  const sessionId = React.useMemo(() => getSessionId(), []);

  const [editors, setEditors] = useState<DocumentPresenceEditor[]>([]);
  const [sessionCount, setSessionCount] = useState(0);
  const [presenceError, setPresenceError] = useState<string>('');
  const [meta, setMeta] = useState<DocumentResolveMeta | null>(null);
  const [offlineMembers, setOfflineMembers] = useState<DocumentPresenceEditor[]>([]);
  const [shareOpen, setShareOpen] = useState(false);

  const docType = React.useMemo(() => getOoDocumentKind(props.filePath), [props.filePath]);
  const { plugins } = useDocumentAgentPlugins(docType);

  const loadResolve = useCallback(async (): Promise<DocumentResolveMeta | null> => {
    try {
      const st = props.shareToken?.trim();
      const data = (await api.documentResolve(
        st
          ? { shareToken: st }
          : { projectId: props.projectId, filePath: props.filePath },
      )) as DocumentResolveMeta;
      return data?.filePath ? data : null;
    } catch {
      return null;
    }
  }, [props.projectId, props.filePath, props.shareToken]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const data = await loadResolve();
      if (!cancelled && data) setMeta(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadResolve]);

  const rosterReady = Boolean(meta && meta.canChat !== false);
  useEffect(() => {
    if (!rosterReady) return;
    let cancelled = false;
    const load = async () => {
      try {
        const pid = meta?.projectId ?? props.projectId;
        const fp = meta?.filePath ?? props.filePath;
        const st = props.shareToken?.trim() || meta?.shareToken;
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
        /* roster is best-effort */
      }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [meta, props.projectId, props.filePath, props.shareToken, rosterReady]);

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

  const onlineCount = Math.max(editors.length, 1);
  const fallbackFileName = props.filePath.split('/').pop() || props.filePath;
  const fileName = meta?.name || fallbackFileName;
  const canChat = meta?.canChat !== false;
  const canEdit = meta?.canEdit !== false;
  const canAgent = meta?.canAgent !== false;
  const isOwner = meta?.accessRole === 'owner';
  const editorShareToken = props.shareToken?.trim() || meta?.shareToken;
  const effectiveFilePath = meta?.filePath?.trim() || props.filePath;

  const {
    setChatMode,
    resolvedMode,
    waitingPresence,
    showGate,
  } = useDocumentChatMode(onlineCount);

  const { summary: notificationSummary } = useNotificationInbox({
    projectId: meta?.projectId ?? props.projectId,
    type: 'document_share_request',
    enabled: isAuthenticated && isOwner,
  });
  const sharePendingCount = notificationSummary.actionableCount;

  if (!isAuthenticated) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-6 text-sm text-muted-foreground text-center">
        {t('collab_not_authenticated')}
      </div>
    );
  }

  const shareControl =
    canEdit && isOwner ? (
      <DocumentWorkspaceShareButton
        pendingCount={sharePendingCount}
        onClick={() => setShareOpen(true)}
      />
    ) : null;

  const modeSwitchInner =
    resolvedMode && !showGate && canChat ? (
      <DocumentWorkspaceModeSwitch
        mode={resolvedMode}
        onChange={setChatMode}
        onlineCount={canEdit ? onlineCount : undefined}
      />
    ) : null;

  const chromeValue = useMemo(
    () => ({
      onBack: closePluginCollabPanel,
      modeSwitch: modeSwitchInner,
      shareControl,
    }),
    [modeSwitchInner, shareControl],
  );

  const useIntegratedChatHeader =
    canChat && Boolean(resolvedMode) && !waitingPresence && !showGate;

  return (
    /* Fixed-height shell: chat list uses flex-1 min-h-0 h-full (same as main workspace) */
    <div className="flex h-screen flex-col overflow-hidden">
      <DocumentWorkspaceChromeProvider value={chromeValue}>
        <ChatProvider key={i18n.resolvedLanguage} docType={docType} plugins={plugins}>
          <DocumentRoomCollabProvider
            projectId={props.projectId}
            filePath={effectiveFilePath}
            browserSessionId={sessionId}
            userEmail={userEmail}
            onlineCount={onlineCount}
            presenceSessionCount={sessionCount}
            chatMode={resolvedMode}
            canChat={canChat}
            presenceEditors={editors}
            offlineMembers={offlineMembers}
          >
            {!useIntegratedChatHeader ? <DocumentWorkspaceGateHeader /> : null}
            <DocumentWorkspaceChatEnter
              className="flex-1 min-h-0"
              projectId={props.projectId}
              filePath={effectiveFilePath}
              fileName={fileName}
              browserSessionId={sessionId}
              onlineCount={onlineCount}
              resolvedMode={resolvedMode}
              setChatMode={setChatMode}
              waitingPresence={waitingPresence}
              showGate={showGate}
              shareToken={editorShareToken}
              canChat={canChat}
              canAgent={canAgent}
              canEdit={canEdit}
            />
          </DocumentRoomCollabProvider>
        </ChatProvider>
        {isOwner && meta ? (
          <DocumentShareSettingsEnter
            open={shareOpen}
            onOpenChange={setShareOpen}
            projectId={meta.projectId}
            filePath={meta.filePath}
            fileName={fileName}
            isOwner={isOwner}
          />
        ) : null}
      </DocumentWorkspaceChromeProvider>
      {presenceError ? (
        <div className="fixed bottom-2 left-2 right-2 rounded bg-red-50 px-3 py-1.5 text-xs text-red-600">
          {t('collab_presence_error')}: {presenceError}
        </div>
      ) : null}
    </div>
  );
};

export const CollabPanel: React.FC<CollabPanelOptions> = (props) => {
  const { t } = useTranslation('doc');
  // Language follows docContext lang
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
    /* Provider stack matches Main (siteConfig/theme/tooltip/alert/user/chat) */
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
