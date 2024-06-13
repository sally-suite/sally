import React, { useCallback, useContext, useEffect } from 'react';
// import '@chatui/core/es/styles/index.less';
// // 引入组件
// import '@chatui/core/dist/index.css';

import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress'
import { ChatContext } from '../../store/chatContext';
import Bubble from 'chat-list/components/bubble';

import { buildChatMessage } from 'chat-list/utils'
import FilesCard from 'chat-list/components/card-files'
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import ChatFooter from 'chat-list/components/chat-footer';
import { cn } from 'chat-list/lib/utils';

import Loading from '../loading-logo';
import ErrorBoundary from 'chat-list/components/error-boundary'
import { pageView } from 'chat-list/service/log';
import CheckContext from 'chat-list/components/check-context'
import SelectText from 'chat-list/components/selected-text';
import Avatar from 'chat-list/components/avatars';
import ChatHeader from 'chat-list/components/chat-header';
import ToolList from 'chat-list/components/tool-list';
import AgentPanel from '../agent-panel';
import NewChat from 'chat-list/components/new-chat'


interface IChatListProps {
  className?: string;
}

const App = (props: IChatListProps) => {
  const { className } = props;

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
    setPlugins,
    docType,
    platform,
    newChat,
    mode,
    setMode,
    placeholder
  } = context;

  function renderMessageContent(msg: IChatMessage) {

    const { type, content, card, files, text, role } = msg;

    let contentNode;

    if (type === 'progress') {
      contentNode = <CardProgress percentage={msg.content}></CardProgress>;
    }

    if (type === 'card') {
      contentNode = <Bubble className="bubble" type="card" content={card || content} />;
    }

    if (type === 'text') {
      contentNode = <ReactMarkdown showTableMenu={role === 'assistant'} className="bubble text">{(content || text) + ''}</ReactMarkdown>;
    }

    if (type === 'file') {
      contentNode = (
        <FilesCard files={files} />
      )
    }

    if (type === 'parts') {
      contentNode = (
        <FilesCard text={text} files={files} title='' />
      )
    }

    if (msg?.from?.icon) {
      return (
        <div className=' w-full overflow-hidden'>
          <div className='flex flex-row items-center '>
            <Avatar icon={msg?.from?.icon} name={msg?.from?.name} />
          </div>
          {contentNode}
        </div>
      )
    }
    return contentNode;
  }
  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    await sendMsg(buildChatMessage(content, type as ChatMessageType, 'user', { name: user.username }))
  }, [sendMsg])


  const onClearMessage = () => {
    newChat();
  }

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
        <div className='message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white'>
          {/* <Avatar icon={plugin.icon} name={plugin.name} /> */}
          <ReactMarkdown showTableMenu={false} copyContentBtn={false} className="bubble text">{(content || text) + ''}</ReactMarkdown>
        </div>
      )
    }
    return (
      <div className='message-list flex-1 flex flex-col overflow-auto p-2 bg-gradient-to-t from-transparent to-white'>
        {/* <Avatar icon={plugin.icon} name={plugin.name} /> */}
        {content}
      </div>
    )
  }

  useEffect(() => {
    if (!loading) {
      const loading = document.getElementById('loading');
      if (loading) {
        loading.remove();
      }
    }
  }, [loading]);


  if (loading) {
    return (
      <Loading />
    );
  }
  if (mode === 'custom') {
    if (plugin.render) {
      pageView(plugin.action);
      return (
        <div className={cn('flex flex-col h-screen relative bg-white', className)}>
          {/* <ChatHeader /> */}
          <Header title={plugin.name} onBack={() => {
            setMode('chat');
            if (plugin.mode === 'custom') {
              setPlugin(plugins.find(p => p.action === plugins[0].action));
            }
          }} />
          <div className='flex-1 overflow-auto'>
            <ErrorBoundary>
              {plugin.render()}
            </ErrorBoundary>
          </div>
        </div>
      );
    }
  }
  return (
    <div className={cn('flex flex-col h-screen relative bg-white', className)}>
      <ChatHeader />
      {
        messages.length == 0 && (renderIntroduction())
      }
      {
        messages.length > 0 && (
          <MessageList
            className='flex-1 flex flex-col overflow-auto'
            onClear={onClearMessage}
            messages={messages}
            renderMessageContent={renderMessageContent}
          />
        )
      }
      {
        docType === 'sheet' && (
          <div className='w-full flex flex-col'>
            {/* <div className='flex flex-col items-start relative mb-1 '>
              <div className='flex flex-col items-start absolute left-0 bottom-0'>
                <CheckContext />
              </div>
            </div> */}
            <div className='flex flex-row pb-1 justify-between'>
              <div className='flex flex-row items-center'>
                {/* <AgentPanel /> */}
                <CheckContext />
                <ToolList />
              </div>
              {/* <div className='mr-1' >
                <NewChat />
              </div> */}
            </div>
          </div>

        )
      }
      {
        (docType === 'doc' || docType == 'slide') && (
          <div className='w-full flex flex-col'>
            <div className='flex flex-col items-start relative mb-1 '>
              <div className='flex flex-row absolute left-0 bottom-0'>
                <AgentPanel />
                <ToolList />
              </div>
              <div className='flex flex-row mr-1 absolute right-0 bottom-0'>
                <NewChat />
              </div>
            </div>
            <SelectText />
          </div>
        )
      }
      <div>
        <Composer
          canRecord={false}
          text={text}
          placeholder={placeholder || 'Chat with me Or type @ to let agent help you.'}
          onSend={onSendMsg}
          onChange={setText}
          inputOptions={{
            rows: 2,
            disabled: typing,
            autoSize: true,
          }} />
      </div>
      <ChatFooter />
    </div>

  );
};

export default App;
