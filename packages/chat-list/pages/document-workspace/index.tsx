import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Users } from 'lucide-react';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import ChatRender from 'chat-list/components/chat-render';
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
      if (!projectId || !filePath) return;
      try {
        const data = (await api.documentPresence({
          projectId,
          filePath,
          sessionId: sessionIdRef.current,
          action,
        })) as { onlineCount?: number };
        if (typeof data?.onlineCount === 'number') {
          setOnlineCount(data.onlineCount);
        }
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
      postPresence('heartbeat');
    }, 45_000);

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
    <div className="h-screen w-screen flex flex-col bg-white dark:bg-black overflow-hidden">
      <header
        className="flex-shrink-0 h-12 border-b border-gray-200 dark:border-slate-800 flex items-center gap-3 px-4 text-sm"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <a
          href={projectChatUrl}
          className="inline-flex items-center gap-1 text-gray-600 dark:text-slate-400 hover:text-primary"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <ArrowLeft className="h-4 w-4" />
          项目聊天
        </a>
        <span className="text-gray-300 dark:text-slate-600">|</span>
        <span className="font-medium truncate flex-1 dark:text-slate-100" title={meta.name}>
          {meta.name}
        </span>
        <span className="inline-flex items-center gap-1 text-gray-500 dark:text-slate-400 text-xs">
          <Users className="h-3.5 w-3.5" />
          {onlineCount} 在线
        </span>
        <a
          href={window.location.href}
          target="_blank"
          rel="noopener noreferrer"
          className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-500"
          title="新窗口打开"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      </header>

      <div className="flex-1 flex flex-row min-h-0">
        <div className="w-[70%] min-w-0 border-r border-gray-200 dark:border-slate-800">
          <OnlyOfficeEditor
            className="h-full w-full"
            projectId={meta.projectId}
            filePath={meta.filePath}
          />
        </div>
        <div className={cn('w-[30%] min-w-[280px] flex flex-col min-h-0')}>
          <div className="flex-shrink-0 px-3 py-2 border-b border-gray-200 dark:border-slate-800 text-xs font-medium text-gray-600 dark:text-slate-400">
            文档协作（与项目会话共用，专属文档会话后续版本）
          </div>
          <ChatRender className="flex-1 min-h-0 overflow-hidden" />
        </div>
      </div>
    </div>
  );
};

export default DocumentWorkspacePage;
