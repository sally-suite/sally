import React, { useCallback, useContext, useEffect } from 'react';
import '@chatui/core/es/styles/index.less';
// 引入组件
import Chat, { Icon } from '@chatui/core';
// 引入样式
import '@chatui/core/dist/index.css';

import { IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import ReactMarkdown from 'chat-list/components/markdown';
import { ChatContext } from '../../store/chatContext';
import Bubble from 'chat-list/components/bubble';
import sheetApi from '@api/sheet';
import { buildChatMessage, existMentions } from 'chat-list/utils'
import TaskList from 'chat-list/components/card-tasks/progress'
import { LucideIcon, Smile } from 'lucide-react';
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
    plugin
  } = context;

  function renderMessageContent(msg: IChatMessage) {
    const { type, content } = msg;
    let contentNode;
    if (type === 'card') {
      contentNode = <Bubble className="Bubble" type="card" content={content} />;
    }

    if (type === 'text') {
      contentNode = <ReactMarkdown className="Bubble text">{content + ''}</ReactMarkdown>;
    }

    if (msg?.from?.icon) {
      const ItemIcon = msg?.from?.icon as unknown as LucideIcon
      return (
        <div>
          {
            msg?.from?.name !== '/' && (
              <span className='text-slate-400'>
                {/* {msg?.from?.name} */}
                {msg?.from?.icon && typeof msg?.from?.icon == 'object' && (
                  <ItemIcon height={24} width={24} className='py-1' color='#000' />
                )}
                {/* <Icon type={msg?.from?.avatar} className='w-4 h-4' /><span>{msg?.from?.name}</span> */}
              </span>
            )
          }
          {/* <Icon type={msg?.from?.avatar} className='w-4 h-4' /> */}
          {contentNode}
        </div>
      )
    }
    return contentNode;
  }
  const onSendMsg = useCallback((type: string, content: string) => {
    sendMsg(buildChatMessage(content, type as any, 'user', { name: user.username }))
  }, [sendMsg])

  useEffect(() => {
    if (!loading) {
      const loading = document.getElementById('loading');
      if (loading) {
        loading.remove();
      }
    }
  }, [loading]);

  useEffect(() => {
    sheetApi.getEmail();
  }, []);

  if (loading) {
    return null;
  }

  return (
    <Chat
      text={text}
      locale="en-US"
      placeholder={'Chat with me Or type @ to let agent help you.'}
      navbar={null}
      messages={messages}
      renderMessageContent={renderMessageContent}
      onSend={onSendMsg}
      onInputChange={setText}
      quickReplies={replies}
      onQuickReplyClick={quickReply}
      inputOptions={{
        disabled: typing,
        autoSize: true,
      }}
      Composer={Composer}
    />
  );
};

export default App;
