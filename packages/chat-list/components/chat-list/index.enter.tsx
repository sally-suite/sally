import React, { useCallback, useContext, useEffect } from 'react';
import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import TaskProgressBar from 'chat-list/components/task-progress-bar';
import MessageOutboundQueue from 'chat-list/components/message-outbound-queue';

import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress';
import { ChatContext } from '../../store/chatContext';
import Bubble from 'chat-list/components/bubble';

import { buildChatMessage } from 'chat-list/utils';
import { stopChatAgent } from 'chat-list/utils/chat-agent';
import FilesCard from 'chat-list/components/card-files';
import CardEmailPreview from 'chat-list/components/card-email-preview';
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import ChatFooter from 'chat-list/components/chat-footer';
import { cn } from 'chat-list/lib/utils';
import TreeView from 'chat-list/components/tree-view';

import Loading from '../loading';
import ErrorBoundary from 'chat-list/components/error-boundary';
import { pageView } from 'chat-list/service/log';
import { isTextSelectionDocType } from 'chat-list/utils/oo-document-kind';
import DocumentContext from 'chat-list/components/document-context';
import Avatar from 'chat-list/components/avatars';
import StructuredMessageRender, {
  thinkingPayloadFromMessage,
} from 'chat-list/components/structured-message-render';
import DocumentMessageAuthorLabel from 'chat-list/components/document-message-author-label';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { senderFromAuthorEmail } from 'chat-list/utils/document-message-author';
import ChatHeader from 'chat-list/components/chat-header';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { chatHomePath } from 'chat-list/utils/chat-project-path.enter';
import LanguageSelect from 'chat-list/components/language-select';
import Message from '../message';
import TextSelectionToolbar from 'chat-list/components/text-selection-toolbar';
import EnalbeThinking from '../enable-thinking';
import ToolMessage from 'chat-list/components/tool-message';
import ProjectFilesPanel from '../project-files-panel';


interface IChatListProps {
  className?: string;
  /** Document workspace sidebar: avoid full-screen loading overlay */
  embedded?: boolean;
}

const App = (props: IChatListProps) => {
  const { className, embedded = false } = props;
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
    currentProject,
    stopAgent,
  } = context;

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
          docType={docType}
          copyContentBtn={role === 'assistant'}
          className="bubble text"
          mathRender={'katex'}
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
    return (
      <div className="w-full flex flex-col">
        <DocumentMessageAuthorLabel message={msg} plugin={plugin} />
        {contentNode}
      </div>
    );
  }, [platform, docType, sendMsg, plugin]);

  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    const session = getDocumentSession();
    const from =
      session && user?.email
        ? senderFromAuthorEmail(user.email)
        : { name: user.username };
    const outgoing = buildChatMessage(content, type as ChatMessageType, 'user', from);
    if (session) {
      outgoing.documentBrowserSessionId = session.browserSessionId;
      if (user?.email) {
        outgoing.documentAuthorEmail = user.email;
      }
    }
    await sendMsg?.(outgoing);
  }, [sendMsg, user.email, user.username]);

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
        <div className='message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white dark:to-slate-950'>
          {/* <Avatar icon={plugin.icon} name={plugin.name} /> */}
          <ReactMarkdown showTableMenu={false} copyContentBtn={false} className="bubble text">{(content || text) + ''}</ReactMarkdown>
        </div>
      );
    }
    return (
      <div className='message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white dark:to-slate-950'>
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
        navigate(chatHomePath(currentProject?.id ?? 0));
      }
    } else {
      if (plugins?.length > 0) {
        setPlugin(plugins[0]);
      }
    }

  }, [agent, currentProject?.id, navigate, plugins, setMode, setPlugin]);

  useEffect(() => {
    if (!user.isAuthenticated) {
      return;
    }
    loadPrompts();
  }, [user.isAuthenticated]);


  const documentSession = getDocumentSession();
  const embeddedInDocument = embedded || Boolean(documentSession);

  if (loading || !plugin) {
    return (
      <div className={cn(
        embeddedInDocument
          ? 'flex flex-1 min-h-0 relative flex-col bg-white dark:bg-black items-center justify-center'
          : 'flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-black items-center justify-center',
        className,
      )}>
        <Loading />
      </div>
    );
  }

  if (mode[plugin.action] == 'custom' && plugin.render) {
    pageView(plugin.action);
    return (
      <div className={cn('flex flex-col h-screen relative bg-white dark:bg-black', className)}>
        {/* <ChatHeader /> */}
        <Header
          onBack={() => {
            navigate(chatHomePath(currentProject?.id ?? 0));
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
      className={cn(
        embeddedInDocument
          ? 'flex flex-col h-full min-h-0 flex-1 relative bg-white dark:bg-black'
          : 'flex flex-col h-screen relative bg-white dark:bg-black',
        className,
      )}
      onPaste={handlePaste}
      onDrop={handleDrop}
    >
      <ChatHeader />
      {/* <div className="absolute top-8 left-1/2 -translate-x-1/2 z-20">
        <ViewToggle />
      </div> */}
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
          // leftActions={[
          //    {
          //     children: <ToolList />
          //    }
          // ]}
          rightActions={[
            {
              children: <EnalbeThinking />
            }
          ]}
          leftActions={[
            {
              children: <ProjectFilesPanel />
            }
          ]}
        />
      </div>
      <ChatFooter />
      <LanguageSelect />
      {
        isTextSelectionDocType(docType) && (
          <TextSelectionToolbar />
        )
      }
    </div>

  );
};

export default App;
