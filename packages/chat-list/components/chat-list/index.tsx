import React, { useCallback, useEffect } from 'react';
import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import TaskProgressBar from 'chat-list/components/task-progress-bar';
import MessageOutboundQueue from 'chat-list/components/message-outbound-queue';

import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useUserStore } from 'chat-list/store/user-core/user-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import Bubble from 'chat-list/components/bubble';
import { getServerCard } from 'chat-list/components/card-registry';

import { buildChatMessage } from 'chat-list/utils';
import { stopChatAgent } from 'chat-list/utils/chat-agent';
import FilesCard from 'chat-list/components/card-files';
import CardEmailPreview from 'chat-list/components/card-email-preview';
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import ChatFooter from 'chat-list/components/chat-footer';
import { cn } from 'chat-list/lib/utils';
import TreeView from 'chat-list/components/tree-view';

import Loading from '../loading-logo';
import ErrorBoundary from 'chat-list/components/error-boundary';
import { pageView } from 'chat-list/service/log';
import { isTextSelectionDocType } from 'chat-list/utils/oo-document-kind';
import DocumentContext from 'chat-list/components/document-context';
import Avatar from 'chat-list/components/avatars';
import StructuredMessageRender, {
  thinkingPayloadFromMessage,
} from 'chat-list/components/structured-message-render';
import ChatHeader from 'chat-list/components/chat-header';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import LanguageSelect from 'chat-list/components/language-select';
import Message from '../message';
import TextSelectionToolbar from 'chat-list/components/text-selection-toolbar';
import SurveyPopup from 'chat-list/components/survey-popup'
import Button from '../button';
import { PauseCircle } from 'lucide-react';
import EnalbeThinking from '../enable-thinking';
import MCPManagerAction from 'chat-list/components/mcp-manager';
import ToolMessage from 'chat-list/components/tool-message';
import ProjectFilesPanel from '../project-files-panel';
interface IChatListProps {
  className?: string;
}

/**
 * Main chat UI: message list, composer, tool cards; agent switched via /:agent/* routes.
 */
const App = (props: IChatListProps) => {
  const { className } = props;
  const { t } = useTranslation('base');
  const navigate = useNavigate();
  const { agent } = useParams();
  const messages = useSessionStore((s) => s.messages);
  const viewMode = useSessionStore((s) => s.viewMode);
  const loading = useAgentStore((s) => s.loading);
  const plugin = useAgentStore((s) => s.plugin);
  const plugins = useAgentStore((s) => s.plugins);
  const user = useUserStore((s) => s.user);
  const text = useComposerStore((s) => s.text);
  const setText = useComposerStore((s) => s.setText);
  const placeholder = useComposerStore((s) => s.placeholder);
  const fileList = useComposerStore((s) => s.fileList);
  const setFileList = useComposerStore((s) => s.setFileList);
  const mode = useComposerStore((s) => s.mode);
  const sendMsg = chatActions.sendMsg;
  const setPlugin = chatActions.setPlugin;
  const setMode = chatActions.setMode;
  const docType = chatActions.docType;
  const platform = chatActions.platform;
  const newChat = chatActions.newChat;
  const loadPrompts = chatActions.loadPrompts;
  const mcpRegistry = chatActions.mcpRegistry;
  const addUserMCPServer = chatActions.addUserMCPServer;
  const removeUserMCPServer = chatActions.removeUserMCPServer;
  const stopAgent = chatActions.stopAgent;

  const renderMessageContent = useCallback(function (msg: IChatMessage) {

    const { type, content, card, files, text, role, } = msg;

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
          docType={docType}
          copyContentBtn={role === 'assistant'}
          className="bubble text"
          mathRender={'katex'}
          msgId={msg._id}
          onFlowAction={(action, data) => {
            sendMsg?.(buildChatMessage(action, 'text', 'user'));
          }}
        >
          {(content || text) + ''}
        </ReactMarkdown>
      )
    }

    if (type === 'file') {
      contentNode = (
        <FilesCard files={files} />
      );
    }

    if (type === 'parts') {
      contentNode = (
        <FilesCard text={text} files={files} title='' />
      );
    }

    if (type === 'email') {
      try {
        const emailData = typeof content === 'string' ? JSON.parse(content) : content;
        contentNode = (
          <Bubble className="bubble" type="card">
            <CardEmailPreview
              subject={emailData.subject}
              body={emailData.body}
              isHtml={emailData.isHtml}
              to={emailData.to}
              cc={emailData.cc}
              bcc={emailData.bcc}
              mode={emailData.mode || 'send'}
            />
          </Bubble>
        );
      } catch (e) {
        console.error('Failed to parse email data:', e);
        contentNode = <Bubble className="bubble" type="card" content={content} />;
      }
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
          <div className='flex flex-col items-start context'>
            {ContextElement}
            {contentNode}
          </div>
        );
      }
    }
    if (msg?.from?.icon) {
      return (
        <div className=' w-full'>
          <div className='flex flex-row items-center '>
            <Avatar icon={msg?.from?.icon} name={msg?.from?.name} />
          </div>
          {contentNode}
        </div>
      );
    }
    return contentNode;
  }, [platform, docType, sendMsg]);

  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    await sendMsg(buildChatMessage(content, type as ChatMessageType, 'user', { name: user.username }));
  }, [sendMsg]);


  const onClearMessage = () => {
    newChat();
  };

  const renderIntroduction = () => {
    let content: string | React.ReactNode = "";
    if (plugin) {
      content =
        typeof plugin.introduce == 'string'
          ? plugin.introduce
          : plugin.introduce();
    }
    if (typeof content === 'string') {
      return (
        <div className='message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white dark:to-card'>
          <ReactMarkdown showTableMenu={false} copyContentBtn={false} className="bubble text">{(content || text) + ''}</ReactMarkdown>
        </div>
      );
    }
    return (
      <div className='message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white dark:to-card'>
        {content}
      </div>
    );
  };

  function onAbort() {
    stopChatAgent(stopAgent, plugin);
  }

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
      const loading = document.getElementById('loading');
      if (loading) {
        loading.remove();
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
      const plg = plugins.find(p => p.action === tarAgent);
      if (plg) {
        setMode(plg.action, plg.mode || 'chat');
        setPlugin(plg);
      } else {
        navigate('/');
      }
    } else {
      if (plugins?.length > 0) {
        setPlugin(plugins[0]);
      }
    }

  }, [agent]);

  useEffect(() => {
    if (!user.isAuthenticated) {
      return;
    }
    loadPrompts();
  }, [user.isAuthenticated]);


  if (loading || !plugin) {
    return (
      <div className={cn('flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-card items-center justify-center', className)}>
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
            setPlugin(plugins[0]);
            setMode(plugins[0].action, 'chat');
          }}
        >
          <Avatar icon={plugin.icon} name={plugin.name} />
        </Header>
        <div className='flex-1 overflow-auto'>
          <ErrorBoundary>
            {plugin.render()}
          </ErrorBoundary>
        </div>
      </div>
    );

  }

  return (
    <div
      className={cn('flex flex-col h-screen relative bg-white dark:bg-card', className)}
      onPaste={handlePaste}
      onDrop={handleDrop}
    >
      <ChatHeader />
      {viewMode === 'tree' ? (
        <TreeView className="flex-1" direction="vertical" />
      ) : messages.length == 0 ? (
        <div className='flex-1 flex flex-col overflow-auto'>
          <Message key={plugin.action} timestamp='' message={{ _id: "0", type: 'text', content: '' }} renderMessageContent={renderIntroduction} />
        </div>
      ) : (
        <MessageList
          className="flex-1 flex flex-col overflow-auto"
          messages={messages}
          renderMessageContent={renderMessageContent}
        />
      )}
  
      <TaskProgressBar />
      <MessageOutboundQueue />
      <div>
        <Composer
          context={<DocumentContext />}
          canRecord={false}
          text={text}
          placeholder={placeholder || t('agent.sally.placeholder') || 'Chat with me Or type @ to let agent help you.'}
          onSend={onSendMsg}
          onChange={setText}
          inputOptions={{
            rows: 2,
            disabled: loading,
            autoSize: true,
          }}
          rightActions={[
            {
              children: <EnalbeThinking />
            }
          ]}
          leftActions={[
            {
              children: <ProjectFilesPanel />
            },
            {
              children: <MCPManagerAction context={{ mcpRegistry, addUserMCPServer, removeUserMCPServer }} />
            }
          ]}
        />
      </div>
      <ChatFooter />
      <LanguageSelect />
      <SurveyPopup />
      {
        isTextSelectionDocType(docType) && (
          <TextSelectionToolbar />
        )
      }
    </div>

  );
};

export default App;
