import React, { useCallback, useEffect, useMemo } from 'react';
import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import TaskProgressBar from 'chat-list/components/task-progress-bar';

import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useActiveRunStatus } from 'chat-list/store/chat-core/run-store';
import { useUserStore } from 'chat-list/store/user-core/user-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { platform as getPlatform } from 'chat-list/utils';
import Bubble from 'chat-list/components/bubble';
import { getServerCard } from 'chat-list/components/card-registry';

import { buildChatMessage } from 'chat-list/utils';
import FilesCard from 'chat-list/components/card-files';
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import { cn } from 'chat-list/lib/utils';
import TreeView from 'chat-list/components/tree-view';
import ViewToggle from 'chat-list/components/view-toggle';
import SessionUsage from 'chat-list/components/session-usage';

import Loading from '../loading-logo';
import ErrorBoundary from 'chat-list/components/error-boundary';
import { pageView } from 'chat-list/service/log';
import { RenderContext } from 'chat-list/components/document-context';
import Avatar from 'chat-list/components/avatars';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import LanguageSelect from 'chat-list/components/language-select';
import Message from '../message';
import TextSelectionToolbar from 'chat-list/components/text-selection-toolbar';
import ToolMessage from 'chat-list/components/tool-message';
import StructuredMessageRender, {
  thinkingPayloadFromMessage,
} from 'chat-list/components/structured-message-render';
import MCPManagerAction from 'chat-list/components/mcp-manager';
import PermissionModeSelect from 'chat-list/components/permission-mode-select';
import { isTextSelectionDocType } from 'chat-list/utils/oo-document-kind';
import ModelSelect from 'chat-list/components/model-select/selector';
import ComposerContextBar from 'chat-list/components/composer-context-bar';
import { ElectronTitleBar } from 'chat-list/components/electron-titlebar';
import useMacElectron from 'chat-list/hook/useMacElectron';
import {
  type ChatRenderLayoutConfig,
  resolveChatRenderLayout,
} from './chat-render-layout';

export interface ChatRenderCoreProps {
  className?: string;
  layout?: ChatRenderLayoutConfig;
}

const disclaimer = (
  <p className="text-xs text-gray-400 dark:text-muted-foreground">AI-generated, for reference only</p>
);

function ComposerFooter({ messages, showUsage }: { messages: IChatMessage[]; showUsage: boolean }) {
  if (showUsage) {
    return (
      <div className="flex items-center justify-center gap-3 py-1">
        <SessionUsage messages={messages} />
        {disclaimer}
      </div>
    );
  }
  return <div className="flex items-center justify-center py-1">{disclaimer}</div>;
}

export default function ChatRenderCore(props: ChatRenderCoreProps) {
  const { className, layout: layoutPartial } = props;
  const layout = resolveChatRenderLayout(layoutPartial);
  const isMacElectron = useMacElectron();
  const { t } = useTranslation('base');
  const navigate = useNavigate();
  const { agent } = useParams();

  // 精确订阅各 store 切片（不再订阅整个 ChatContext）：流式、输入、设置等无关状态
  // 变化不再触发本组件及其子树重渲染（设计文档 §8 阶段 5）
  const messages = useSessionStore((s) => s.messages);
  const viewMode = useSessionStore((s) => s.viewMode);
  const loading = useAgentStore((s) => s.loading);
  const plugin = useAgentStore((s) => s.plugin);
  const plugins = useAgentStore((s) => s.plugins);
  const { status, typing } = useActiveRunStatus();
  const text = useComposerStore((s) => s.text);
  const setText = useComposerStore((s) => s.setText);
  const placeholder = useComposerStore((s) => s.placeholder);
  const fileList = useComposerStore((s) => s.fileList);
  const setFileList = useComposerStore((s) => s.setFileList);
  const mode = useComposerStore((s) => s.mode);
  const setMode = useComposerStore((s) => s.setAgentMode);
  const user = useUserStore((s) => s.user);
  const platform = useMemo(() => getPlatform(), []);
  // Provider 静态 props 与编排动作：经 chatActions 代理读取，不触发订阅
  const docType = chatActions.docType;
  const mcpRegistry = chatActions.mcpRegistry;
  const addUserMCPServer = chatActions.addUserMCPServer;
  const removeUserMCPServer = chatActions.removeUserMCPServer;

  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    await chatActions.sendMsg(buildChatMessage(content, type as ChatMessageType, 'user', { name: user.username }));
  }, [user.username]);

  const renderMessageContent = useCallback(function (msg: IChatMessage) {
    const { type, content, card, files, text, role } = msg;

    let contentNode;

    if (type === 'progress') {
      contentNode = <CardProgress percentage={msg.content}></CardProgress>;
    }

    if (type === 'tool') {
      contentNode = (
        <Bubble className="bubble" type="card">
          <ToolMessage tool={msg.tool || { status: 'running', name: 'tool' }} />
        </Bubble>
      );
    }

    if (type === 'thinking' || thinkingPayloadFromMessage(msg)) {
      contentNode = <StructuredMessageRender message={msg} />;
    }

    if (type === 'card' && !thinkingPayloadFromMessage(msg)) {
      // 服务端持久化卡片（审批卡等）：按 serverCard 元数据经 card-registry
      // 还原为交互卡（切换会话/刷新后恢复）；live 卡片仍走 content 渲染。
      const ServerCard = msg.serverCard ? getServerCard(msg.serverCard.name) : undefined;
      contentNode = ServerCard ? (
        <Bubble className="bubble" type="card">
          <ServerCard data={msg.serverCard.data} />
        </Bubble>
      ) : (
        <Bubble className="bubble" type="card" content={card || content} />
      );
    }

    if (type === 'text') {
      contentNode = (
        <ReactMarkdown
          showDownload={true}
          docType={docType}
          copyContentBtn={role === 'assistant'}
          className="bubble text"
          mathRender={(platform == 'google' || docType == 'slide') ? 'mathjax' : 'katex'}
          usage={msg.usage}
          msgId={msg._id}
          onFlowAction={(action, data) => {
            chatActions.sendMsg?.(buildChatMessage(action, 'text', 'user'));
          }}
        >
          {(content || text) + ''}
        </ReactMarkdown>
      );
    }

    if (type === 'file') {
      contentNode = <FilesCard files={files} />;
    }

    if (type === 'parts') {
      contentNode = <FilesCard text={text} files={files} title="" />;
    }

    if (msg.context) {
      let ContextElement;
      try {
        ContextElement = plugin?.renderMessageContext?.(msg.context, msg.contextItems);
      } catch (e) {
        console.error(e);
      }
      if (ContextElement) {
        contentNode = (
          <div className="flex flex-col items-start context">
            {ContextElement}
            {contentNode}
          </div>
        );
      }
    }
    if (msg?.from?.icon) {
      return (
        <div className=" w-full">
          <div className="flex flex-row items-center ">
            <Avatar icon={msg?.from?.icon} name={msg?.from?.name} />
          </div>
          {contentNode}
        </div>
      );
    }
    return contentNode;
  }, [platform, docType, plugin]);

  const renderIntroduction = () => {
    let content: string | React.ReactNode = '';
    if (plugin) {
      content =
        typeof plugin.introduce == 'string' ? plugin.introduce : plugin.introduce();
    }
    if (typeof content === 'string') {
      return (
        <div className="message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white dark:to-card">
          <ReactMarkdown showTableMenu={false} copyContentBtn={false} className="bubble text">
            {(content || text) + ''}
          </ReactMarkdown>
        </div>
      );
    }
    return (
      <div className="message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white dark:to-card">
        {content}
      </div>
    );
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (platform == 'wps') {
      return;
    }
    const clipboardData = e.clipboardData || (window as any).clipboardData;
    const files = clipboardData.files;
    const filesArray = Array.from(files) as File[];
    if (filesArray.length > 0) {
      e.preventDefault();
      setFileList([...fileList, ...filesArray]);
    }
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const files = e.dataTransfer.files;
    const filesArray = Array.from(files) as File[];
    if (filesArray.length > 0) {
      e.preventDefault();
      setFileList([...fileList, ...filesArray]);
    }
  };

  useEffect(() => {
    if (!loading) {
      const loadingEl = document.getElementById('loading');
      if (loadingEl) {
        loadingEl.remove();
      }
    }
  }, [loading]);

  useEffect(() => {
    let tarAgent = agent;
    if (!tarAgent) {
      const queryString = window.location.search;
      const params = new URLSearchParams(queryString);
      tarAgent = params.get('agent');
    }

    if (tarAgent) {
      const plg = plugins.find((p) => p.action === tarAgent);
      if (plg) {
        setMode(plg.action, plg.mode || 'chat');
        chatActions.setPlugin(plg);
      } else {
        navigate('/');
      }
    } else {
      chatActions.setPlugin(plugins[0]);
    }
  }, [agent, plugins]);

  useEffect(() => {
    if (!user.isAuthenticated) {
      return;
    }
    chatActions.loadPrompts();
    // loadPrompts is not memoized in ChatProvider; only refetch when auth becomes true.
  }, [user.isAuthenticated]);

  if (loading) {
    return (
      <div
        className={cn(
          'flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-card items-center justify-center',
          className,
        )}
      >
        <Loading />
      </div>
    );
  }

  if (mode[plugin.action] == 'custom' && plugin.render) {
    pageView(plugin.action);
    return (
      <div className={cn('flex flex-col h-screen relative bg-white dark:bg-card', className)}>
        <Header
          onBack={() => {
            navigate(`/`);
            chatActions.setPlugin(plugins[0]);
            setMode(plugins[0].action, 'chat');
          }}
        >
          <Avatar icon={plugin.icon} name={plugin.name} />
        </Header>
        <div className="flex-1 overflow-auto">
          <ErrorBoundary>{plugin.render()}</ErrorBoundary>
        </div>
      </div>
    );
  }

  const hasMessages = messages.length > 0;
  const effectiveViewMode =
    layout.enableTreeLayout ? viewMode : 'linear';
  const collapseLeading = layout.composerCollapseLeadingActions;

  const composerActions = {
    rightActions: [{ children: <ModelSelect /> }],
    leftActions: [
      {
        children: (
          <MCPManagerAction context={{ mcpRegistry, addUserMCPServer, removeUserMCPServer }} />
        ),
      },
      { children: <PermissionModeSelect /> },
    ],
  };

  const composerBlock = (
    <>
      {docType === 'chat' && <ComposerContextBar />}
      <Composer
        context={<RenderContext />}
        canRecord={false}
        collapseLeadingActions={collapseLeading}
        showSendHint
        text={text}
        placeholder={
          placeholder || t('agent.sally.placeholder') || 'Chat with me Or type @ to let agent help you.'
        }
        onSend={onSendMsg}
        onChange={setText}
        inputOptions={{
          rows: 2,
          disabled: typing || status !== 'done',
          autoSize: true,
        }}
        rightActions={composerActions.rightActions}
        leftActions={composerActions.leftActions}
      />
      <ComposerFooter messages={messages} showUsage={layout.showSessionTokenUsage} />
    </>
  );

  const showViewToggle =
    layout.showConversationViewToggle && (messages?.length || 0) > 0;

  return (
    <div
      className={cn('flex flex-col h-screen relative bg-white dark:bg-card', className)}
      onPaste={handlePaste}
      onDrop={handleDrop}
    >
      {isMacElectron ? (
        <ElectronTitleBar center={showViewToggle ? <ViewToggle /> : undefined} />
      ) : showViewToggle ? (
        <div className="absolute top-[3px] left-1/2 -translate-x-1/2 z-20">
          <ViewToggle />
        </div>
      ) : null}

      {effectiveViewMode === 'tree' ? (
        <div className="flex-1 flex flex-row overflow-hidden">
          <div className="flex-1 min-w-0 border-r border-gray-100 dark:border-border flex flex-col">
            <TreeView className="flex-1" />
          </div>
          <div className="w-[400px] shrink-0 flex flex-col">
            {!hasMessages ? (
              <div className="flex-1 flex flex-col items-center justify-center px-4">
                <div className="w-full max-w-2xl flex flex-col items-center gap-6">
                  <div className="text-center">
                    <h1 className="text-2xl font-semibold text-gray-800 dark:text-foreground tracking-tight">
                      Hi, I'm Sally, Welcome. 👋
                    </h1>
                  </div>
                  <div className="w-full">
                    <Message
                      key={plugin.action}
                      timestamp=""
                      message={{ _id: '0', type: 'text', content: '' }}
                      renderMessageContent={renderIntroduction}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <MessageList
                className="flex-1 flex flex-col overflow-auto"
                messages={messages}
                renderMessageContent={renderMessageContent}
              />
            )}
            <TaskProgressBar />
            <div>{composerBlock}</div>
          </div>
        </div>
      ) : (
        <>
          {!hasMessages ? (
            <div className="flex-1 flex flex-col items-center justify-center px-4">
              <div className="w-full max-w-[700px] min-w-[330px] flex flex-col items-center gap-6">
                <div className="text-center">
                  <h1 className="text-2xl font-semibold text-gray-800 dark:text-foreground tracking-tight">
                    Hi, I'm Sally, Welcome. 👋
                  </h1>
                </div>
                <div className="w-full">
                  <Message
                    key={plugin.action}
                    timestamp=""
                    message={{ _id: '0', type: 'text', content: '' }}
                    renderMessageContent={renderIntroduction}
                  />
                </div>
                <div className="w-full">
                  <TaskProgressBar />
                  {composerBlock}
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-[700px] min-w-[330px] mx-auto flex-1 flex flex-col overflow-hidden">
              <MessageList
                className="flex-1 flex flex-col overflow-auto"
                messages={messages}
                renderMessageContent={renderMessageContent}
              />
            </div>
          )}
          {hasMessages && (
            <div className="w-full max-w-[700px] mx-auto shrink-0">
              <TaskProgressBar />
              <div>{composerBlock}</div>
            </div>
          )}
        </>
      )}

      <LanguageSelect />
      {(isTextSelectionDocType(docType) || docType == 'chat') && <TextSelectionToolbar />}
    </div>
  );
}