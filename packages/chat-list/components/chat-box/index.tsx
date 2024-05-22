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
import { LucideIcon, Settings, TextCursor, TextCursorInput } from 'lucide-react';
import FilesCard from 'chat-list/components/card-files'
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import ChatFooter from 'chat-list/components/chat-footer';
import { cn } from 'chat-list/lib/utils';

import { useNavigate, useParams } from 'react-router-dom';
import Loading from '../loading-logo';
import ErrorBoundary from 'chat-list/components/error-boundary'
import { pageView } from 'chat-list/service/log';
import CheckContext from 'chat-list/components/check-context'
import SelectText from 'chat-list/components/selected-text';
import Avatar from 'chat-list/components/avatars';
import ChatHeader from 'chat-list/components/chat-header';
import ToolsRender from 'chat-list/components/render-tools'
import ToolList from 'chat-list/components/tool-list';
import AgentPanel from '../agent-panel';
import NewChat from 'chat-list/components/new-chat'

import styles from './index.module.css';

interface IChatListProps {
  className?: string;
}

const App = (props: IChatListProps) => {
  const { className } = props;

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
    newChat,
    mode,
    setMode
  } = context;

  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    await sendMsg(buildChatMessage(content, type as ChatMessageType, 'user', { name: user.username }))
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
    return (
      <Loading />
    );
  }

  return (
    <div className={styles.chatBox} >
      <div className={styles.topBar}>
        <div className={styles.agentPanel}>

        </div>
        <div className={styles.toolPanel}>

        </div>
      </div>
      <div className={styles.input}>
        <input type="text" />
        <div className={styles.inputBar}>
          <div className={styles.leftActions}>

          </div>
          <div className={styles.rightActions}>

          </div>
        </div>
      </div>
    </div>

  );
};

export default App;
