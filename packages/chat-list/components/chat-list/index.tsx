import React, { useContext, useEffect } from 'react';
import '@chatui/core/es/styles/index.less';
// 引入组件
import Chat from '@chatui/core';
// 引入样式
import '@chatui/core/dist/index.css';

import { IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import ReactMarkdown from 'chat-list/components/markdown';
import { ChatContext } from '../../store/chatContext';
import Bubble from 'chat-list/components/bubble';
import sheetApi from '@api/sheet';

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
  } = context;

  function renderMessageContent(msg: IChatMessage) {
    const { type, content } = msg;
    if (type === 'card') {
      return <Bubble className="Bubble" type="card" content={content} />;
    }
    if (type === 'text') {
      return <ReactMarkdown className="Bubble text">{content}</ReactMarkdown>;
    }
  }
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
      placeholder={'Type / to start, Or chat with me'}
      navbar={null}
      messages={messages}
      renderMessageContent={renderMessageContent}
      onSend={sendMsg}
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
