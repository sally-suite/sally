import React, { useEffect, useLayoutEffect, useState } from 'react';
import SlideApiTester from 'chat-list/components/slide-api-tester';
import { attachSlideApiTestGlobals } from 'chat-list/components/slide-api-tester/slide-api-test-runner';
import { Button } from 'chat-list/components/ui/button';
import { setDocumentSession } from 'chat-list/utils/document-session';
import { waitForOnlyOfficeDocumentApi } from 'chat-list/utils/onlyoffice-enterprise-connector';
import { cn } from 'chat-list/lib/utils';

export interface DocumentWorkspaceSlideApiTestProps {
  projectId: number;
  filePath: string;
  fileName: string;
  browserSessionId: string;
  canEdit?: boolean;
  shareToken?: string;
  onBackToChat?: () => void;
  className?: string;
}

/** MOCK 专用：文档工作区侧栏 Slide API 测试（仅 MOCK=true + enterprise enter 构建生效） */
const DocumentWorkspaceSlideApiTestMock: React.FC<DocumentWorkspaceSlideApiTestProps> = ({
  projectId,
  filePath,
  fileName,
  browserSessionId,
  canEdit = true,
  shareToken,
  onBackToChat,
  className,
}) => {
  const [apiReady, setApiReady] = useState(false);
  const [apiWaitTimedOut, setApiWaitTimedOut] = useState(false);

  useLayoutEffect(() => {
    setDocumentSession({
      projectId,
      filePath,
      fileName,
      browserSessionId,
      chatMode: 'solo',
      onlineCount: 1,
      shareToken,
      canChat: false,
      canAgent: false,
      canEdit,
    });
    attachSlideApiTestGlobals();
    return () => setDocumentSession(null);
  }, [projectId, filePath, fileName, browserSessionId, shareToken, canEdit]);

  useEffect(() => {
    let cancelled = false;
    setApiReady(false);
    setApiWaitTimedOut(false);
    void waitForOnlyOfficeDocumentApi(120_000).then((ok) => {
      if (cancelled) return;
      setApiReady(ok);
      if (!ok) setApiWaitTimedOut(true);
    });
    return () => {
      cancelled = true;
    };
  }, [projectId, filePath]);

  return (
    <div className={cn('flex flex-col flex-1 min-h-0 h-full overflow-hidden bg-slate-50', className)}>
      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-gray-200 dark:border-slate-800 px-2 py-1.5 bg-white dark:bg-black">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
          Slide API 测试（mock）
        </span>
        {onBackToChat && (
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs shrink-0" onClick={onBackToChat}>
            返回聊天
          </Button>
        )}
      </div>
      {!apiReady && (
        <div className="shrink-0 px-3 py-2 text-xs text-amber-800 bg-amber-50 border-b border-amber-100">
          {apiWaitTimedOut
            ? 'OnlyOffice Automation API 未就绪：请确认左侧编辑器已加载完成，或刷新页面重试。'
            : '等待 OnlyOffice 文档 API…（编辑器加载完成后即可调用 slideApi）'}
        </div>
      )}
      <SlideApiTester embedded className="flex-1 min-h-0" />
    </div>
  );
};

export default DocumentWorkspaceSlideApiTestMock;
