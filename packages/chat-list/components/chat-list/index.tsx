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
import { LucideIcon } from 'lucide-react';
import FilesCard from 'chat-list/components/card-files'
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import ChatFooter from 'chat-list/components/chat-footer';
import ToolList from 'chat-list/components/tool-list';
import { cn } from 'chat-list/lib/utils';

interface IChatListProps {
  className?: string;
}

const App = (props: IChatListProps) => {
  const { className } = props;
  // const [loading, setLoading] = useState(true);
  // const { user } = useContext(UserContext);
  const context = useContext(ChatContext);
  const {
    messages,
    loading,
    replies,
    typing,
    sendMsg,
    quickReply,
    text,
    setText,
    user,
    plugin,
    updateMsg,
    setPlugin,
    plugins,
    setPlugins,
    resetList,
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
            <div className='text-[20px]'>{msg?.from?.icon} {msg?.from?.name}</div>
            {contentNode}
          </div>
        )
      }
      const ItemIcon = msg?.from?.icon as unknown as LucideIcon;
      return (
        <div className=' w-full overflow-hidden'>
          <div className='flex flex-row'>
            <span className='text-slate-400'>
              {msg?.from?.icon && typeof msg?.from?.icon == 'object' && (
                <ItemIcon height={24} width={24} className='py-1' color='#000' />
              )}
            </span>
            <span>
              {msg?.from?.name}
            </span>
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
  const clearMemory = useCallback(() => {
    plugins.forEach((plg) => {
      plg.shortTermMemory = [];
      plg.memory = [];
    })
  }, [plugins]);
  const onClearMessage = () => {
    clearMemory();
    resetList([]);
  }

  useEffect(() => {
    if (!loading) {
      const loading = document.getElementById('loading');
      if (loading) {
        loading.remove();
      }
    }
  }, [loading]);

  // if (loading) {
  //   return null;
  // }

  if (plugin.render) {
    return (
      <div className='flex flex-col h-screen'>
        <Header title={plugin.name} onBack={() => {
          setPlugin(plugins.find(p => p.action === 'sally'))
        }} />
        <div className='flex-1 overflow-auto'>
          {
            plugin.render()
          }
        </div>
      </div>

    );
  }

  return (
    <div className={cn('flex flex-col h-screen relative bg-white', className)}>
      <ToolList className="absolute top-0 right-0" />
      <MessageList className='flex-1 flex flex-col overflow-auto' onClear={onClearMessage} messages={messages} renderMessageContent={renderMessageContent} />
      <div className=''>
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
