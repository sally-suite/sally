import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Users } from 'lucide-react';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import DocumentWorkspaceChat from 'chat-list/components/document-workspace-chat';
import Header from 'chat-list/components/header';
import { decodeFileRef, getChatSpaBase } from 'chat-list/utils/document-url';
import api from '@api/index';
import userApi from '@api/user';
import { cn } from 'chat-list/lib/utils';

interface ResolveResult {
  projectId: number;
  filePath: string;
  name: string;
  canView: boolean;
  canEdit: boolean;
}

const DocumentWorkspacePage: React.FC = () => {
  const { projectId: projectIdParam, fileRef = '' } = useParams<{
    projectId: string;
    fileRef: string;
  }>();
  const projectId = Number(projectIdParam);
  const filePath = useMemo(() => decodeFileRef(fileRef), [fileRef]);

  const [meta, setMeta] = useState<ResolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState(0);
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

  const postPresence = useCallback(
    async (action: 'join' | 'leave' | 'heartbeat') => {
      if (!Number.isFinite(projectId) || !filePath) return;
      try {
        const data = (await api.documentPresence({
          projectId,
          filePath,
          sessionId: sessionIdRef.current,
          action,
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
    [projectId, filePath],
  );

  useEffect(() => {
    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) {
      setError('无效的文档链接');
      return;
    }

    let cancelled = false;
    (async () => {
      setError(null);
      try {
        const data = (await api.documentResolve({
          projectId,
          filePath,
        })) as ResolveResult;
        if (!data?.filePath) {
          throw new Error('无法解析文件');
        }
        if (cancelled) return;
        setMeta(data);
        await syncProjectContext(projectId);
        await postPresence('join');
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : '加载失败');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectId, filePath, syncProjectContext, postPresence]);

  useEffect(() => {
    if (!meta?.canEdit) return undefined;
    const interval = window.setInterval(() => {
      void postPresence('heartbeat');
    }, 20_000);

    const onLeave = () => {
      const body = JSON.stringify({
        projectId,
        filePath,
        sessionId: sessionIdRef.current,
        action: 'leave',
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
      void postPresence('leave');
    };
  }, [meta?.canEdit, projectId, filePath, postPresence]);

  const projectChatUrl = `${getChatSpaBase()}#/`;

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

  if (!meta.canEdit) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 p-6">
        <p>该文件类型不支持在线编辑。</p>
        <a href={projectChatUrl} className="text-primary underline text-sm">返回项目聊天</a>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-row bg-white dark:bg-black overflow-hidden">
      <div className="w-[70%] min-w-0 h-full border-r border-gray-200 dark:border-slate-800">
        <OnlyOfficeEditor
          className="h-full w-full"
          projectId={meta.projectId}
          filePath={meta.filePath}
        />
      </div>
      <div className={cn('w-[30%] min-w-[280px] h-full flex flex-col min-h-0')}>
        <Header
          className="flex-shrink-0 rounded-none border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-black px-2 py-1.5"
          onBack={() => {
            window.location.href = projectChatUrl;
          }}
          rightActions={
            <span
              className="inline-flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400 shrink-0"
              title="当前在线编辑人数（按账号去重）"
            >
              <Users className="h-3.5 w-3.5" />
              {onlineCount}
            </span>
          }
        >
          <span
            className="truncate text-sm font-medium text-gray-800 dark:text-slate-100 max-w-full"
            title={meta.name}
          >
            {meta.name}
          </span>
        </Header>
        <DocumentWorkspaceChat
          projectId={meta.projectId}
          filePath={meta.filePath}
          fileName={meta.name}
          browserSessionId={sessionIdRef.current}
          onlineCount={onlineCount}
          className="flex-1 min-h-0"
        />
      </div>
    </div>
  );
};

export default DocumentWorkspacePage;
