import React, { useCallback, useContext, useEffect } from 'react';
import '@chatui/core/es/styles/index.less';
// 引入组件
import Chat, { } from '@chatui/core';
// 引入样式
import '@chatui/core/dist/index.css';

import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress'
import { ChatContext } from '../../store/chatContext';
import Bubble from 'chat-list/components/bubble';

import { buildChatMessage } from 'chat-list/utils'
import { LucideIcon } from 'lucide-react';
import FilesCard from 'chat-list/components/card-files'
import { TooltipProvider } from 'chat-list/components/ui/tooltip';

const App = () => {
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
    updateMsg
  } = context;

  function renderMessageContent(msg: IChatMessage) {

    const { type, content, files, text, role } = msg;
    // if (role === 'user' && type === 'text') {
    //   return <Bubble className="Bubble" type="text" content={content} />;
    // }
    if (role == 'system') {
      return null;
    }

    let contentNode;

    if (type === 'progress') {
      contentNode = <CardProgress percentage={msg.content}></CardProgress>;
    }

    if (type === 'card') {
      contentNode = <Bubble className="Bubble" type="card" content={content} />;
    }

    if (type === 'text') {
      contentNode = <ReactMarkdown className="Bubble text">{content + ''}</ReactMarkdown>;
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
      const ItemIcon = msg?.from?.icon as unknown as LucideIcon
      return (
        <div className=' w-full overflow-hidden'>
          {
            msg?.from?.name !== 'sally' && (
              <span className='text-slate-400'>
                {msg?.from?.icon && typeof msg?.from?.icon == 'object' && (
                  <ItemIcon height={24} width={24} className='py-1' color='#000' />
                )}
              </span>
            )
          }
          {
            msg?.from?.name === 'sally' && <div className='text-[24px]'>👱‍♀️</div>
          }
          {contentNode}
        </div>
      )
    }
    return contentNode;
  }
  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    await sendMsg(buildChatMessage(content, type as any, 'user', { name: user.username }))
  }, [sendMsg])

  useEffect(() => {
    if (!loading) {
      const loading = document.getElementById('loading');
      if (loading) {
        loading.remove();
      }
    }
  }, [loading]);

  if (loading) {
    return null;
  }

  return (
    <TooltipProvider>
      <Chat
        text={text}
        locale="en-US"
        placeholder={'Chat with me Or type @ to let agent help you.'}
        navbar={null}
        messages={messages}
        renderMessageContent={renderMessageContent}
        onSend={onSendMsg}
        onInputChange={setText}
        quickReplies={[]}
        onQuickReplyClick={quickReply}
        inputOptions={{
          disabled: typing,
          autoSize: true,
        }}
        Composer={Composer}
      />
    </TooltipProvider>

  );
};

export default App;
