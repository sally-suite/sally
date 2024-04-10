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
import { LucideIcon, Settings } from 'lucide-react';
import FilesCard from 'chat-list/components/card-files'
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import ChatFooter from 'chat-list/components/chat-footer';
import ToolList from 'chat-list/components/tool-list';
import { cn } from 'chat-list/lib/utils';

import { useNavigate } from 'react-router-dom';
import Loading from '../loading-logo';
import { useTranslation } from 'react-i18next';
import ErrorBoundary from 'chat-list/components/error-boundary'
import { pageView } from 'chat-list/service/log';
import CheckContext from 'chat-list/components/check-context'
import SelectText from 'chat-list/components/selected-text';
import SallyAvatar from 'chat-list/components/avatars/sally'

interface IChatListProps {
  className?: string;
}

const App = (props: IChatListProps) => {
  const { className } = props;
  const { t } = useTranslation('base');

  // const [loading, setLoading] = useState(true);
  // const { user } = useContext(UserContext);
  const navigate = useNavigate();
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
    newChat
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
      if (typeof msg?.from?.icon == 'string') {
        return (
          <div className=' w-full overflow-hidden'>
            <div className='text-[20px]'>
              <span>{msg?.from?.icon}</span>
              <span className='text-base ml-1'>{msg?.from?.name}</span>
            </div>
            {contentNode}
          </div>
        )
      }
      const ItemIcon = msg?.from?.icon as unknown as LucideIcon;
      console.log(ItemIcon)
      return (
        <div className=' w-full overflow-hidden'>
          <div className='flex flex-row'>
            <span className='text-slate-400'>
              {msg?.from?.icon && (typeof msg?.from?.icon == 'object' || typeof msg?.from?.icon == 'function') && (
                <ItemIcon height={24} width={24} className='py-1' color='#000' />
              )}
            </span>
            <span className='text-base ml-1'>{msg?.from?.name}</span>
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

  const gotoSetting = () => {
    navigate(`/setting/${plugin.id}`)
  }



  useEffect(() => {
    if (!loading) {
      const loading = document.getElementById('loading');
      if (loading) {
        loading.remove();
      }
    }
  }, [loading]);

  if (plugin.render) {
    pageView(plugin.action);
    return (
      <div className='flex flex-col h-screen bg-white'>
        <Header title={plugin.name} onBack={() => {
          setPlugin(plugins.find(p => p.action === 'sally'))
        }} />
        <div className='flex-1 overflow-auto'>
          <ErrorBoundary>
            {plugin.render()}
          </ErrorBoundary>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <Loading />
    );
  }

  return (
    <div className={cn('flex flex-col h-screen relative bg-white', className)}>
      {/* <ToolList className="" /> */}
      {
        plugin.id && (
          <Settings onClick={gotoSetting} height={20} width={20} className="absolute top-1 right-7 text-gray-500 z-20 cursor-pointer transition-all pointer-events-auto" />
        )
      }
      <MessageList
        className='flex-1 flex flex-col overflow-auto'
        onClear={onClearMessage}
        messages={messages}
        renderMessageContent={renderMessageContent}
      />
      {
        docType === 'sheet' && (
          <CheckContext />
        )
      }
      {
        docType === 'doc' && platform == 'office' && (
          <SelectText />
        )
      }
      <div>
        <Composer
          canRecord={true}
          text={text}
          placeholder={'Chat with me Or type @ to let agent help you.'}
          onSend={onSendMsg}
          onChange={setText}
          inputOptions={{
            disabled: typing,
            autoSize: true,
          }} />
      </div>
      <ChatFooter />
    </div>

  );
};

export default App;
