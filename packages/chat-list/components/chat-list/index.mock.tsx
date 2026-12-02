/**
 * MOCK 专用（webpack 在 MOCK=true 时优先解析本文件）。
 * Slide 侧栏插件：聊天 ↔ Slide API Tester 切换；其它 docType 走真实聊天页。
 */
import React, { useContext, useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';
// Must be ./index.tsx — bare ./index resolves to index.mock.tsx again (infinite render).
import EnterChat from './index.tsx';
import SlideApiTester from 'chat-list/components/slide-api-tester';
import { attachSlideApiTestGlobals } from 'chat-list/components/slide-api-tester/slide-api-test-runner';
import { Button } from 'chat-list/components/ui/button';
import { ChatContext } from 'chat-list/store/chatContext';
import { cn } from 'chat-list/lib/utils';

interface IChatListMockProps {
  className?: string;
  embedded?: boolean;
}

type SlideMockPanel = 'chat' | 'slide-api';

const ChatListSlideMock: React.FC<IChatListMockProps> = ({ className, embedded = false }) => {
  const { docType } = useContext(ChatContext);
  const [panel, setPanel] = useState<SlideMockPanel>('chat');

  useEffect(() => {
    if (panel === 'slide-api') {
      attachSlideApiTestGlobals();
    }
  }, [panel]);

  if (docType !== 'slide') {
    return <EnterChat className={className} embedded={embedded} />;
  }

  if (panel === 'slide-api') {
    return (
      <div
        className={cn(
          'flex flex-col min-h-0 overflow-hidden bg-slate-50',
          embedded ? 'h-full flex-1' : 'h-screen',
          className,
        )}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-gray-200 dark:border-border px-2 py-1.5 bg-white dark:bg-card">
          <span className="text-xs font-semibold text-slate-700 dark:text-foreground truncate">
            Slide API 测试（mock）
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs shrink-0"
            onClick={() => setPanel('chat')}
          >
            返回聊天
          </Button>
        </div>
        <SlideApiTester embedded className="flex-1 min-h-0" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col min-h-0',
        embedded ? 'h-full flex-1' : 'h-screen',
        className,
      )}
    >
      <div className="shrink-0 flex items-center justify-end gap-2 border-b border-gray-200 dark:border-border px-2 py-1 bg-white dark:bg-card">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 text-xs gap-1"
          title="Slide API 测试侧栏（mock）"
          onClick={() => setPanel('slide-api')}
        >
          <FlaskConical className="h-3.5 w-3.5" />
          API 测试
        </Button>
      </div>
      <EnterChat className="flex-1 min-h-0" embedded />
    </div>
  );
};

export default ChatListSlideMock;
