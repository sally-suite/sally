import React, { useCallback, useEffect } from 'react';
import { ChatMessageType, IChatMessage } from 'chat-list/types/message';
import Composer from 'chat-list/components/composer';
import TaskProgressBar from 'chat-list/components/task-progress-bar';
import MessageOutboundQueue from 'chat-list/components/message-outbound-queue';

import ReactMarkdown from 'chat-list/components/markdown';
import CardProgress from 'chat-list/components/card-progress';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useUserStore } from 'chat-list/store/user-core/user-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import Bubble from 'chat-list/components/bubble';
import { getServerCard } from 'chat-list/components/card-registry';

import { buildChatMessage } from 'chat-list/utils';
import { stopChatAgent } from 'chat-list/utils/chat-agent';
import FilesCard from 'chat-list/components/card-files';
import CardEmailPreview from 'chat-list/components/card-email-preview';
import Header from 'chat-list/components/header';
import MessageList from 'chat-list/components/message-list';
import DocumentRoomUnreadSync, {
  DocumentRoomCollabBar,
} from 'chat-list/components/document-room-unread-sync/index';
import DocumentRoomMentionPicker from 'chat-list/components/document-room-mention-picker/index';
import {
  DocumentRoomMessageActions,
  DocumentRoomMessageMeta,
  documentRoomMessageRowClass,
  highlightDocumentMentionText,
} from 'chat-list/components/document-room-message-meta/index';
import { DocumentRoomSystemMessageLine } from 'chat-list/components/document-room-system-message/index';
import { isDocumentRoomSystemMessage } from 'chat-list/utils/document-room-system-message';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context';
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
import { enrichDocumentOutboundUserMessage } from 'chat-list/utils/document-outbound-message';
import { classifyDocumentRoomMentions } from 'chat-list/utils/document-human-mention';
import { logDocRoom } from 'chat-list/utils/document-room-debug';
import { documentWorkspaceAgentMentionLabel } from 'chat-list/utils/document-agent-display';
import ChatHeader from 'chat-list/components/chat-header';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { chatHomePath } from 'chat-list/utils/chat-project-path';
import LanguageSelect from 'chat-list/components/language-select';
import Message from '../message';
import TextSelectionToolbar from 'chat-list/components/text-selection-toolbar';
import EnalbeThinking from '../enable-thinking';
import ToolMessage from 'chat-list/components/tool-message';
import ProjectFilesPanel from '../project-files-panel';
import MCPManagerAction from 'chat-list/components/mcp-manager';
import { ProjectUrlSync } from 'chat-list/hook/useProjectUrlSync';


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
  const messages = useSessionStore((s) => s.messages);
  const viewMode = useSessionStore((s) => s.viewMode);
  const loading = useAgentStore((s) => s.loading);
  const plugin = useAgentStore((s) => s.plugin);
  const plugins = useAgentStore((s) => s.plugins);
  const currentProject = useProjectStore((s) => s.currentProject);
  const user = useUserStore((s) => s.user);
  const text = useComposerStore((s) => s.text);
  const setText = useComposerStore((s) => s.setText);
  const placeholder = useComposerStore((s) => s.placeholder);
  const fileList = useComposerStore((s) => s.fileList);
  const setFileList = useComposerStore((s) => s.setFileList);
  const mode = useComposerStore((s) => s.mode);
  const sendMsg = chatActions.sendMsg;
  const appendMsg = chatActions.appendMsg;
  const setPlugin = chatActions.setPlugin;
  const setMode = chatActions.setMode;
  const docType = chatActions.docType;
  const platform = chatActions.platform;
  const loadPrompts = chatActions.loadPrompts;
  const mcpRegistry = chatActions.mcpRegistry;
  const addUserMCPServer = chatActions.addUserMCPServer;
  const removeUserMCPServer = chatActions.removeUserMCPServer;
  const stopAgent = chatActions.stopAgent;
  const roomCollab = useDocumentRoomCollab();

  const renderMessageContent = useCallback(function (msg: IChatMessage) {

    const { type, content, card, files, text, role, } = msg;

    if (isDocumentRoomSystemMessage(msg)) {
      return (
        <div className="w-full flex justify-center py-0.5">
          <DocumentRoomSystemMessageLine message={msg} />
        </div>
      );
    }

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
      // 服务端持久化卡片（审批卡等）：按 serverCard 元数据经 card-registry
      // 还原为交互卡（切换会话/刷新后恢复）；live 卡片仍走 content 渲染。
      const ServerCard = msg.serverCard ? getServerCard(msg.serverCard.name) : undefined;
      contentNode = ServerCard ? (
        <Bubble className="bubble" type="card">
          <ServerCard data={msg.serverCard.data} />
        </Bubble>
      ) : (
        <Bubble className="bubble" type="card" content={card || content} />
      );
    }

    if (type === 'text') {
      const raw = String(content || text || '');
      if (getDocumentSession() && roomCollab?.enabled && msg.role === 'user') {
        contentNode = (
          <div className="bubble text text-sm whitespace-pre-wrap break-keep [overflow-wrap:break-word] w-fit max-w-full px-3 py-2 rounded-lg bg-muted/30">
            {highlightDocumentMentionText(raw)}
          </div>
        );
      } else {
        contentNode = (
          <ReactMarkdown
            docType={docType}
            copyContentBtn={role === 'assistant'}
            className="bubble text"
            mathRender={'katex'}
            msgId={msg._id}
            onFlowAction={(action) => {
              const from =
                getDocumentSession() && user?.email
                  ? senderFromAuthorEmail(user.email)
                  : { name: user.username };
              const outgoing = enrichDocumentOutboundUserMessage(
                buildChatMessage(action, 'text', 'user', from),
                {
                  userEmail: user?.email,
                  userName: user.username,
                  roomCollab,
                  implicitIntent: 'mdflow',
                },
              );
              sendMsg?.(outgoing);
            }}
          >
            {raw}
          </ReactMarkdown>
        );
      }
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
    if (msg.documentQuotePreview?.text) {
      const replyTargetId = msg.documentReplyToMessageId;
      contentNode = (
        <>
          <button
            type="button"
            className="mb-1 max-w-full w-fit text-left rounded border border-border/80 bg-muted/40 px-2 py-1 text-[10px] text-muted-foreground hover:bg-muted/60 transition-colors"
            onClick={() => {
              if (replyTargetId) {
                scrollToDocumentRoomMessage(replyTargetId);
                roomCollab?.markMessageRead(msg._id);
              }
            }}
          >
            <span className="font-medium text-foreground">{msg.documentQuotePreview.authorLabel}</span>
            <span className="mx-1">·</span>
            {msg.documentQuotePreview.text}
          </button>
          {contentNode}
        </>
      );
    }
    const roomSide =
      roomCollab?.enabled && (msg.position === 'left' || msg.position === 'right')
        ? msg.position
        : null;

    return (
      <div
        className={cn(
          'flex flex-col',
          roomSide === 'right' && 'max-w-[85%] w-fit ml-auto items-end text-right',
          roomSide === 'left' && 'max-w-[85%] w-fit mr-auto items-start text-left',
          !roomSide && 'w-full',
          documentRoomMessageRowClass(msg, roomCollab),
        )}
      >
        <DocumentMessageAuthorLabel message={msg} plugin={plugin} />
        {contentNode}
        <DocumentRoomMessageMeta message={msg} />
        <DocumentRoomMessageActions message={msg} />
      </div>
    );
  }, [platform, docType, sendMsg, plugin, roomCollab, user.email, user.username]);

  const onSendMsg = useCallback(async (type: ChatMessageType, content: string) => {
    const from =
      getDocumentSession() && user?.email
        ? senderFromAuthorEmail(user.email)
        : { name: user.username };
    const outgoing = enrichDocumentOutboundUserMessage(
      buildChatMessage(content, type as ChatMessageType, 'user', from),
      {
        userEmail: user?.email,
        userName: user.username,
        roomCollab,
      },
    );
    // Document room: @ a human collaborator (without @-ing an agent) is a
    // person-to-person note — commit it locally so document-thread-sync posts
    // it to the shared thread (and offline mention notifications fire), but
    // skip the agent dispatch entirely.
    if (
      getDocumentSession() &&
      roomCollab?.trackUnread &&
      type === 'text' &&
      String(content || '').trim()
    ) {
      const { agentMentioned, humanEmails } = classifyDocumentRoomMentions(
        String(content || ''),
        {
          plugins,
          editors: roomCollab?.editors || [],
          offlineMembers: roomCollab?.offlineMembers,
        },
      );
      if (humanEmails.length > 0 && !agentMentioned) {
        logDocRoom('room', 'human-only mention, skip agent dispatch', { humanEmails });
        appendMsg?.(outgoing);
        return;
      }
    }
    await sendMsg?.(outgoing);
  }, [sendMsg, appendMsg, plugins, user.email, user.username, roomCollab]);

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

    // Intentionally omit setMode/setPlugin from deps: ChatProvider exposes a new
    // setAgentMode reference each render; including it retriggers this effect
    // every paint and can freeze the add-in (Maximum update depth exceeded).
  }, [agent, currentProject?.id, plugins]);

  useEffect(() => {
    if (!user.isAuthenticated) {
      return;
    }
    loadPrompts();
  }, [user.isAuthenticated]);


  useEffect(() => {
    if (!roomCollab?.pendingComposerInsert) return;
    const snippet = roomCollab.consumeComposerInsert();
    if (snippet) {
      setText(text ? `${text.replace(/\s*$/, '')} ${snippet}` : snippet);
    }
  }, [roomCollab?.pendingComposerInsert, roomCollab, setText, text]);

  useEffect(() => {
    const reply = roomCollab?.pendingReply;
    if (!reply || !roomCollab?.enabled) return;
    const token = `@${reply.authorLabel} `;
    setText((prev) => {
      if (prev.includes(`@${reply.authorLabel}`)) return prev;
      const trimmed = prev.trim();
      return trimmed ? `${token}${trimmed} ` : token;
    });
  }, [roomCollab?.pendingReply?.messageId, roomCollab?.enabled, setText]);

  const documentSession = getDocumentSession();
  const embeddedInDocument = embedded || Boolean(documentSession);
  const roomChatMode = embeddedInDocument && documentSession?.chatMode === 'room';
  const showRoomCollabBar = roomChatMode && Boolean(roomCollab?.enabled);
  const suppressComposerAgentMention = roomChatMode && Boolean(roomCollab?.trackUnread);
  const composerPlaceholder = documentSession
    ? t('enterprise.input_placeholder', { agent: documentWorkspaceAgentMentionLabel(plugin) })
    : placeholder || t('agent.sally.placeholder') || 'Chat with me Or type @ to let agent help you.';

  if (loading || !plugin) {
    return (
      <div className={cn(
        embeddedInDocument
          ? 'flex flex-1 min-h-0 relative flex-col bg-white dark:bg-card items-center justify-center'
          : 'flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-card items-center justify-center',
        className,
      )}>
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
          ? 'flex flex-col h-full min-h-0 flex-1 relative bg-white dark:bg-card'
          : 'flex flex-col h-screen relative bg-white dark:bg-card',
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
        <div className='flex-1 flex flex-col overflow-auto min-h-0'>
          {showRoomCollabBar ? <DocumentRoomCollabBar /> : null}
          <Message key={plugin.action} timestamp='' message={{ _id: "0", type: 'text', content: '' }} renderMessageContent={renderIntroduction} />
        </div>
      ) : (
        <>
          {showRoomCollabBar ? <DocumentRoomCollabBar /> : null}
          <MessageList
            className="flex-1 flex flex-col overflow-auto"
            messages={messages}
            renderMessageContent={renderMessageContent}
          />
        </>
      )}

      <TaskProgressBar />
      <MessageOutboundQueue />
      <div>
        {roomCollab?.pendingReply && (
          <div className="mx-2 mt-1 flex items-start gap-2 rounded-md border border-border bg-muted/30 px-2 py-1 text-[11px]">
            <div className="flex-1 min-w-0">
              <span className="text-muted-foreground">{t('enterprise.reply')} </span>
              <span className="font-medium">{roomCollab.pendingReply.authorLabel}</span>
              <div className="truncate text-muted-foreground">{roomCollab.pendingReply.text}</div>
            </div>
            <button
              type="button"
              className="shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => roomCollab.clearReply()}
            >
              ×
            </button>
          </div>
        )}
        <DocumentRoomMentionPicker />
        <Composer
          context={<DocumentContext />}
          canRecord={false}
          text={text}
          placeholder={composerPlaceholder}
          onSend={onSendMsg}
          onChange={setText}
          suppressAgentMention={suppressComposerAgentMention}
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
            },
            {
              children: (
                <MCPManagerAction
                  showLabel
                  context={{ mcpRegistry, addUserMCPServer, removeUserMCPServer }}
                />
              ),
            },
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

/** Enterprise project URL sync for memory-router plugin entries that mount `chat-list` directly. */
function ChatListWithProjectSync(props: IChatListProps) {
  return (
    <>
      <ProjectUrlSync />
      <App {...props} />
    </>
  );
}

export default ChatListWithProjectSync;
