import React, { useCallback, useContext, useEffect } from 'react';
import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import TaskProgressBar from 'chat-list/components/task-progress-bar';

import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress';
import { ChatContext } from '../../store/chatContext';
import Bubble from 'chat-list/components/bubble';

import { buildChatMessage } from 'chat-list/utils';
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
import CheckContext from 'chat-list/components/check-context';
import SelectText from 'chat-list/components/selected-text';
import Avatar from 'chat-list/components/avatars';
import ChatHeader from 'chat-list/components/chat-header';
import ToolList from 'chat-list/components/tool-list';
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
import ViewToggle from '../view-toggle';


interface IChatListProps {
  className?: string;
}

const App = (props: IChatListProps) => {
  const { className } = props;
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
          <ToolMessage status={msg.tool?.status || 'running'} content={msg.tool?.text || ''} />
        </Bubble>
      );
    }

    if (type === 'card') {
      contentNode = <Bubble className="bubble" type="card" content={card || content} />;
    }

    if (type === 'text') {
      contentNode = (
        <ReactMarkdown
          docType={docType}
          copyContentBtn={role === 'assistant'}
          className="bubble text"
          mathRender={(platform == 'google' || docType == 'slide') ? 'mathjax' : 'katex'}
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
  }, [platform, docType]);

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

  function renderInputContext() {
    if (docType == 'doc' || docType == 'slide' || docType == 'side' || docType == 'email') {
      return (
        <SelectText />
      );
    } else if (docType == 'sheet') {
      return (
        <CheckContext />
      );
    }
    return null;
  }

  function onAbort() {
    if (plugin) {
      plugin.stop();
    }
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
      <div className={cn('flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-black items-center justify-center', className)}>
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
      className={cn('flex flex-col h-screen relative bg-white dark:bg-black', className)}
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
      {/* <div className=' w-full flex flex-row items-center z-20 relative'>
        <div className='flex flex-row absolute left-1 bottom-0 right-1 justify-between'>
          <ToolList />
        </div>
      </div> */}
      {/* <div className=' w-full flex flex-row items-center z-20 relative'>
        <div className='flex flex-row absolute left-1 bottom-0 right-1 justify-between'>
          <TaskProgressBar />
        </div>
      </div> */}
      <TaskProgressBar />
      <div>
        <Composer
          context={renderInputContext()}
          canRecord={false}
          text={text}
          placeholder={placeholder || t('agent.sally.placeholder') || 'Chat with me Or type @ to let agent help you.'}
          onSend={onSendMsg}
          onChange={setText}
          inputOptions={{
            rows: 2,
            disabled: typing || status !== 'done',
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
        (docType == 'doc' || docType == 'side' || docType == 'email' || docType == 'slide') && (
          <TextSelectionToolbar />
        )
      }
    </div>

  );
};

export default App;
