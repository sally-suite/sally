import React, { useCallback, useContext, useEffect } from 'react';
import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import TaskProgressBar from 'chat-list/components/task-progress-bar';

import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress';
import { ChatContext } from '../../store/chatContext';
import Bubble from 'chat-list/components/bubble';

import { buildChatMessage } from 'chat-list/utils';
import { stopChatAgent } from 'chat-list/utils/chat-agent';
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
// import EnalbeThinking from '../enable-thinking';
import ToolMessage from 'chat-list/components/tool-message';
import StructuredMessageRender, {
  thinkingPayloadFromMessage,
} from 'chat-list/components/structured-message-render';
import MCPManagerAction from 'chat-list/components/mcp-manager';
import PermissionModeSelect from 'chat-list/components/permission-mode-select';
import { isTextSelectionDocType } from 'chat-list/utils/oo-document-kind';
import ModelSelect from 'chat-list/components/model-select/selector';
import ComposerContextBar from 'chat-list/components/chat-render/composer-context-bar';
import { ElectronTitleBar } from 'chat-list/components/electron-titlebar';
import useMacElectron from 'chat-list/hook/useMacElectron';

interface IChatListProps {
  className?: string;
}


const App = (props: IChatListProps) => {
  const { className } = props;
  const isMacElectron = useMacElectron();
  const { t } = useTranslation('base');
  const navigate = useNavigate();
  const { agent } = useParams();


  // const [loading, setLoading] = useState(true);
  // const { user } = useContext(UserContext);
  // const navigate = useNavigate();
  const context = useContext(ChatContext);
  const {
    messages,
    loading,
    typing,
    sendMsg,
    text,
    setText,
    user,
    plugin,
    setPlugin,
    plugins,
    docType,
    newChat,
    mode,
    setMode,
    placeholder,
    status,
    loadPrompts,
    platform,
    setFileList,
    fileList,
    mcpRegistry,
    addUserMCPServer,
    removeUserMCPServer,
    viewMode,
    stopAgent,
  } = context;

  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    await sendMsg(buildChatMessage(content, type as ChatMessageType, 'user', { name: user.username }));
  }, [sendMsg]);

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
      contentNode = <Bubble className="bubble" type="card" content={card || content} />;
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
      console.log(files)
      contentNode = (
        <FilesCard text={text} files={files} title='' />
      );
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
          {/* <Avatar icon={plugin.icon} name={plugin.name} /> */}
          <ReactMarkdown showTableMenu={false} copyContentBtn={false} className="bubble text">{(content || text) + ''}</ReactMarkdown>
        </div>
      );
    }
    return (
      <div className='message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white dark:to-card'>
        {/* <Avatar icon={plugin.icon} name={plugin.name} /> */}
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

    // 获取剪贴板数据
    const clipboardData = e.clipboardData || (window as any).clipboardData;
    // const items = clipboardData.items;
    const files = clipboardData.files;
    const filesArray = Array.from(files) as File[];
    if (filesArray.length > 0) {
      e.preventDefault();
      setFileList([...fileList, ...filesArray]);
    }
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    // e.preventDefault();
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
      const queryString = window.location.search; // 获取查询字符串
      const params = new URLSearchParams(queryString);
      tarAgent = params.get('agent'); // 获取查询参数 foo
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
      setPlugin(plugins[0]);
    }

  }, [agent]);

  useEffect(() => {
    if (!user.isAuthenticated) {
      return;
    }
    loadPrompts();
  }, [user.isAuthenticated]);


  if (loading) {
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
        {/* <ChatHeader /> */}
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

  const hasMessages = messages.length > 0;

  const composerActions = {
    rightActions: [
      { children: <ModelSelect /> },
    ],
    leftActions: [
      { children: <MCPManagerAction showLabel context={{ mcpRegistry, addUserMCPServer, removeUserMCPServer }} /> },
      { children: <PermissionModeSelect /> },
    ],
  };

  return (
    <div
      className={cn('flex flex-col h-screen relative bg-white dark:bg-card', className)}
      onPaste={handlePaste}
      onDrop={handleDrop}
    >
      {isMacElectron ? (
        <ElectronTitleBar center={(messages?.length || 0) > 0 ? <ViewToggle /> : undefined} />
      ) : (
        (messages?.length || 0) > 0 && (
          <div className="absolute top-[3px] left-1/2 -translate-x-1/2 z-20">
            <ViewToggle />
          </div>
        )
      )}

      {viewMode === 'tree' ? (
        /* ── 树形模式：左侧树 + 右侧聊天 ── */
        <div className='flex-1 flex flex-row overflow-hidden'>
          {/* 左侧：树形视图（自由宽度） */}
          <div className='flex-1 min-w-0 border-r border-gray-100 dark:border-border flex flex-col'>
            <TreeView className="flex-1" />
          </div>
          {/* 右侧：聊天 + 输入（固定 400px） */}
          <div className='w-[400px] shrink-0 flex flex-col'>
            {!hasMessages ? (
              <div className='flex-1 flex flex-col items-center justify-center px-4'>
                <div className='w-full max-w-2xl flex flex-col items-center gap-6'>
                  <div className='text-center'>
                    <h1 className='text-2xl font-semibold text-gray-800 dark:text-foreground tracking-tight'>
                      Hi, I'm Sally, Welcome. 👋
                    </h1>
                  </div>
                  <div className='w-full'>
                    <Message
                      key={plugin.action}
                      timestamp=''
                      message={{ _id: "0", type: 'text', content: '' }}
                      renderMessageContent={renderIntroduction}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <MessageList
                className='flex-1 flex flex-col overflow-auto'
                messages={messages}
                renderMessageContent={renderMessageContent}
              />
            )}
            <TaskProgressBar />
            <div>
              {docType === 'chat' && <ComposerContextBar />}
              <Composer
                context={<RenderContext />}
                canRecord={false}
                collapseLeadingActions={1}
                showSendHint
                text={text}
                placeholder={placeholder || t('agent.sally.placeholder') || 'Chat with me Or type @ to let agent help you.'}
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
              <div className="flex items-center justify-center gap-3 py-1"><SessionUsage messages={messages} /><p className="text-xs text-gray-400 dark:text-muted-foreground">AI-generated, for reference only</p></div>
            </div>
          </div>
        </div>
      ) : (
        /* ── 线性模式：限制最大宽度 700px ── */
        <>
          {!hasMessages ? (
            <div className='flex-1 flex flex-col items-center justify-center px-4'>
              <div className='w-full max-w-[700px] min-w-[330px] flex flex-col items-center gap-6'>
                <div className='text-center'>
                  <h1 className='text-2xl font-semibold text-gray-800 dark:text-foreground tracking-tight'>
                    Hi, I'm Sally, Welcome. 👋
                  </h1>
                </div>
                <div className='w-full'>
                  <Message
                    key={plugin.action}
                    timestamp=''
                    message={{ _id: "0", type: 'text', content: '' }}
                    renderMessageContent={renderIntroduction}
                  />
                </div>
                <div className='w-full'>
                  <TaskProgressBar />
                  {docType === 'chat' && <ComposerContextBar />}
                  <Composer
                    context={<RenderContext />}
                    canRecord={false}
                    collapseLeadingActions={1}
                    showSendHint
                    text={text}
                    placeholder={placeholder || t('agent.sally.placeholder') || 'Chat with me Or type @ to let agent help you.'}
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
                  <div className="flex items-center justify-center gap-3 py-1"><SessionUsage messages={messages} /><p className="text-xs text-gray-400 dark:text-muted-foreground">AI-generated, for reference only</p></div>
                </div>
              </div>
            </div>
          ) : (
            <div className='w-full max-w-[700px] min-w-[330px] mx-auto flex-1 flex flex-col overflow-hidden'>
              <MessageList
                className='flex-1 flex flex-col overflow-auto'
                messages={messages}
                renderMessageContent={renderMessageContent}
              />
            </div>
          )}
          {hasMessages && (
            <div className='w-full max-w-[700px] mx-auto shrink-0'>
              <TaskProgressBar />
              <div>
                {docType === 'chat' && <ComposerContextBar />}
                <Composer
                  context={<RenderContext />}
                  canRecord={false}
                  collapseLeadingActions={1}
                  showSendHint
                  text={text}
                  placeholder={placeholder || t('agent.sally.placeholder') || 'Chat with me Or type @ to let agent help you.'}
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
                <div className="flex items-center justify-center gap-3 py-1"><SessionUsage messages={messages} /><p className="text-xs text-gray-400 dark:text-muted-foreground">AI-generated, for reference only</p></div>
              </div>
            </div>
          )}
        </>
      )}

      <LanguageSelect />
      {
        (isTextSelectionDocType(docType) || docType == 'chat') && (
          <TextSelectionToolbar />
        )
      }
    </div>
  );
};

export default App;
