import useMessages from 'chat-list/hook/useMesssages'
import {
  ChatState,
  DocType,
  IChatPlugin,
  IChatStatus,
  ModeType,
} from 'chat-list/types/plugin';
import { ChatMessageWithoutId, IChatMessage } from 'chat-list/types/message';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { findPlugin } from 'chat-list/plugins';
import {
  IChatBody,
} from 'chat-list/types/chat';
import { UserContext } from 'chat-list/store/userContext';
import { chat, completions } from 'chat-list/service/message';
import { buildChatMessage } from 'chat-list/utils/chat';
import { arrayToMarkdownTable, extractMentions, platform, removeMentions, sleep, uuid } from 'chat-list/utils';
import CardPriacy from 'chat-list/components/card-privacy';
import { getUserPrivacyState } from 'chat-list/service/users';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { publish, subscribe, unsubscribe } from 'chat-list/msb/public'
import { parseDocuments } from 'chat-list/utils/file';
import { logEvent, pageView } from 'chat-list/service/log';
import useModel from 'chat-list/hook/useModel';
import toolMap from 'chat-list/tools';
import useAgentTools from 'chat-list/hook/useAgentTools';
import { useTranslation } from 'react-i18next';
import CardMute from 'chat-list/components/card-mute';
import userApi from '@api/user';
import CustomAgent from 'chat-list/plugins/custom';
import { IAgent } from 'chat-list/types/agent';
import ToolMessage from 'chat-list/components/tool-message';
// import sheetApi from '@api/sheet';
// import docApi from '@api/doc';
// import { getValues } from 'chat-list/service/sheet';
const PLATFORM = platform();

const ChatContext = createContext<Partial<ChatState>>({
  platform: PLATFORM,
  text: '',
  loading: false,
  typing: false,
  status: 'done',
  plugins: [],
  messages: [],
  plugin: null,
  replies: [],
  mode: 'chat',
  mute: false,
  model: 'gpt-3.5-turbo',
  dataAsContext: false,
  dataContext: '',
  tools: []
});

const ChatProvider = ({
  docType,
  plugins: insidePlugins,
  children,
}: {
  docType: DocType;
  plugins: IChatPlugin[];
  children: React.ReactNode;
}) => {
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const { user, setUserState, updatePoints } = useContext(UserContext);
  const [plugins, setPlugins] = useState(insidePlugins)
  const tools = toolMap[docType];

  const [plugin, setPlugin] = useState<IChatPlugin>(
    plugins.find((p) => p.action === ('sally'))
  );

  const {
    typing,
    messages,
    appendMsg,
    setTyping,
    prependMsgs,
    updateMsg,
    resetList,
    deleteMsg
  } = useMessages([]);
  const { t } = useTranslation(['base']);
  const context = useRef<ChatState>(null);
  const [mode, setMode] = useState<ModeType>('chat')
  const [mute, setMute] = useState(false);
  const { model, setModel } = useModel(plugin);
  const [conversationId, setConversationId] = useState(uuid());
  const { value: dataAsContext, setValue: setDataAsContext } = useLocalStore<boolean>('sheet-chat-data-context', true);
  const [dataContext, setDataContext] = useState('');
  const { agentTools, colAgents, setAgentTools, setAgentTool, setColAgent, setColAgents } = useAgentTools(plugin, plugins, docType);
  const [replies, setReplies] = useState([]);
  const [status, setStatus] = useState<IChatStatus>('done');
  const handleAt = useCallback(
    (text: string, messages: any) => {
      const input = text.trimEnd().replace(/^[@/]/g, '');
      // const command = extractCommand(text);
      const result = findPlugin(plugins, input);
      if (result.exact) {
        if (plugin && plugin.action === result.plugin.action) {
          return true;
        }
        if (plugin) {
          (plugin as any)['messages'] = messages;
        }
        const msgs = (result.plugin as any)['messages'];
        if (msgs) {
          resetList(msgs);
        } else {
          resetList([]);
        }
        // if exact match set default prompt
        pageView(result.plugin.action)
        setPlugin(result.plugin as IChatPlugin);

        return true;
      }
      return false;
    }, [plugin, plugins])


  const checkPrivacyState = useCallback(async () => {
    const privacyState = await getUserPrivacyState();
    if (!privacyState) {
      const msg = buildChatMessage(
        <CardPriacy
          onConfirm={() => {
            setTyping(true);
            setTimeout(() => {
              appendMsg(
                buildChatMessage(
                  `Welcome Aboard! 🚀 Thank you for confirming our Privacy Policy. We're excited to serve you. If you have any questions or need assistance, feel free to reach out. Let's get started!`,
                  'text',
                  'system'
                )
              );
              setTyping(false)
            }, 1000);
          }}
        />,
        'card',
        'system'
      );
      appendMsg(msg);
    }
    return privacyState;
  }, []);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    let content: string | React.ReactNode =
      "Hi! I'm Sally, your AI assistant, you can type in `/start` to learn about and select desired features, or chat with me.";
    if (plugin) {
      content =
        typeof plugin.introduce == 'string'
          ? plugin.introduce
          : plugin.introduce();
    }
    const message: IChatMessage = buildChatMessage(
      content,
      typeof content == 'string' ? 'text' : 'card',
      'assistant',
      {
        icon: plugin.icon,
        name: plugin.action
      }
    );
    if (messages.length == 0) {
      appendMsg(message);
    }
    await checkPrivacyState();
    setLoading(false);
  }, [plugin, checkPrivacyState, appendMsg]);

  const newChat = () => {
    resetList([])
    plugins.forEach((plg) => {
      plg.shortTermMemory = [];
      plg.memory = [];
      plugin.stop();
    })
    plugin.stop();
    if (typeof plugin.introduce == 'string') {
      appendMsg(buildChatMessage(plugin.introduce || t('base:common.wellcome_message'), 'text', 'assistant', { name: plugin.action, icon: plugin.icon }))
    } else {
      appendMsg(buildChatMessage(plugin.introduce() || t('base:common.wellcome_message'), 'card', 'assistant', { name: plugin.action, icon: plugin.icon }))
    }
  }
  const quickReply = useCallback((item: any) => {
    if (item.action === 'abort') {
      // if (typing) {
      setMute(!mute);
      setTyping(false);
      appendMsg({
        role: 'user',
        content: mute ? 'Okay, you guys keep talking.' : 'Okay, you guys, stop talking!',
        type: 'text',
        position: 'right'
      });
      // }

      // abort();
      return;
    }
    if (plugin) {
      plugin.onQuickReply(item);
    }
  }, [plugin, typing, setTyping, mute]);


  const showProgress = () => {
    // const msg = buildChatMessage(0, 'progress', 'user')
    const msg: ChatMessageWithoutId = {
      _id: uuid(),
      type: 'progress',
      content: 0,
      position: 'right',
      role: 'user',
    }
    appendMsg(msg)
    const id = msg._id;
    return (value: number) => {
      // console.log(value)
      if (value === 100) {
        deleteMsg(id)
        return;
      }
      // console.log(id)
      const msg: ChatMessageWithoutId = {
        type: 'progress',
        content: value,
        position: 'right',
        role: 'user',
      }
      updateMsg(id, msg)
    }
  }

  const sendMsg = useCallback(async (message: IChatMessage) => {
    if (!message.role || message.role === 'user') {
      // role is null or role is user
      const privacyState = await checkPrivacyState();
      if (!privacyState) {
        return;
      }
      const { type, content } = message;
      const text = content as string;
      if (type === 'text' && text) {
        if (text === '/') {
          const home = plugins.find((p) => p.action === 'sally');
          setPlugin(home);
          resetList([]);
          // showIntro(home);
          return;
        }

        if (text.startsWith('@') || text.startsWith('/')) {
          const pass = handleAt(text, messages);
          if (pass) {
            return;
          }
        }
        // check select range or text append to message
        // let appendContent = '';
        // if (docType === 'sheet') {
        //   const range = await sheetApi.getActiveRange();
        //   if (range.colNum > 1 || range.colNum > 1) {
        //     appendContent = arrayToMarkdownTable(range.values, false);
        //   }
        // } else if (docType == 'doc') {
        //   appendContent = await docApi.getSelectedText();
        // }
        // if (appendContent) {
        //   message.content = message.content + '\n' + appendContent;
        //   message.text = message.text + '\n' + appendContent;
        // }
        appendMsg(message);

      } else if (type === 'file') {
        const files = message.files;
        const progress = showProgress();
        const fileContent = await parseDocuments(message.files, async (file, i) => {
          await sleep(300);
          progress(((i + 1) / files.length) * 100)
        });
        if (fileContent) {
          message.content = fileContent;
          message.text = fileContent;
        } else {
          message.text = '';
        }
        appendMsg(message);
      } else if (type === 'parts') {
        const files = message.files;
        const text = message.text;
        const progress = showProgress();
        const fileContent = await parseDocuments(message.files, async (file, i) => {
          await sleep(300);
          progress(((i + 1) / files.length) * 100)
        });
        // const fileNames = message.files.map(p => `1. ${p.name}`).join('\n');
        if (fileContent) {
          message.content = fileContent + '\n' + text;
          // message.type = 'text';
          // message.content = `Here are files:\n${fileNames}\n\n${text}\nlet knowledge handle it.`
        } else {
          message.content = text;
        }
        appendMsg(message);
      } else {
        appendMsg(message);
      }
    }
    setTimeout(() => {
      publish(message)
    }, 0)

  }, [conversationId, model, plugins])


  const subscribeMessage = useCallback(() => {
    if (!context.current) {
      return;
    }
    // subscribe all message from assistant
    subscribe((message) => {

      appendMsg(message)
    }, {
      sender: user.email,
      mentions: [],
      role: 'assistant'
    })
    // current plugin subscribe message from user,no mention
    subscribe(async (message) => {
      try {
        setTyping(true);
        // const { appendMsg } = this.context;
        if (mute) {
          appendMsg(buildChatMessage(<CardMute message={message} onContinue={() => {
            setMute(false);
            sendMsg(message)
          }} />, 'card'))
          return;
        }
        if (typeof message.content === 'string' && message.content.startsWith('@')) {
          message.mentions = extractMentions(message.content);
          message.content = removeMentions(message.content);
          message.text = message.content;
        }

        if (message.content == 'hello' || message.content == 'hi') {
          await sleep(1000);
          appendMsg(buildChatMessage('Hello! How can I assist you today?', 'text'));
          return;
        }

        if (message.content == '你好' || message.content == '你好呀') {
          await sleep(1000);
          appendMsg(buildChatMessage('你好！有什么我可以帮助你的吗？', 'text',));
          return;
        }
        await plugin.onReceive(message);
      } catch (e) {
        console.error(e)
        logEvent('exception', {
          'agent': plugin.action,
          'message': e.message,
        })
        if (e.code === 401) {
          setUserState({
            isAuthenticated: false
          })
        } else {
          appendMsg(buildChatMessage(`Exception: ${e.message}`, 'text'));
        }

      } finally {
        setTyping(false);
      }

    }, {
      sender: plugin.action,
      mentions: [],
      role: 'user'
    })
    // plugin only subscribe message that include mention
    // plugins
    //   .filter(p => p.action !== 'sally')
    //   .forEach((plg) => {
    //     subscribe(async (message) => {
    //       plg.context = context.current;
    //       try {
    //         setTyping(true);
    //         await plg.chatWithAgent(message)
    //       } catch (e) {
    //         console.error(e)
    //         logEvent('exception', {
    //           'agent': plg.action,
    //           'message': e.message,
    //         })
    //         if (e.code === 401) {
    //           setUserState({
    //             isAuthenticated: false
    //           })
    //         } else {
    //           appendMsg(buildChatMessage(`Exception: ${e.message}`, 'text'));
    //         }
    //       } finally {
    //         setTyping(false);
    //       }
    //     }, {
    //       sender: plg.action,
    //       mentions: [plg.action]
    //     })
    //   })
  }, [plugin, conversationId, model]);

  const chatByModel = useCallback(async (args: IChatBody, callback: any) => {

    args.model = args.model || model;
    args.temperature = typeof args.temperature === 'undefined' ? 0.7 : args.temperature;
    const result = await chat(args, callback);
    updatePoints();
    return result;
  }, [model]);

  const loadAgents = async () => {
    if (!user.isAuthenticated) {
      return;
    }
    const list = await userApi.getAgents({
      email: user.email,
      type: docType,
    });
    const customAgents = list.map((agent: IAgent) => {
      return new CustomAgent(agent)
    });
    setPlugins(plugins.filter(p => !p.isCustom).concat(customAgents));
  }

  const showMessage = (message: string) => {
    const msg = buildChatMessage(<ToolMessage status='running' content={`${message}`} />, 'card', 'assistant')
    appendMsg(msg);
    return {
      delete() {
        deleteMsg(msg._id);
      },
      update(message: string) {
        const result = buildChatMessage(<ToolMessage status='running' content={`${message}`} />, 'card', 'assistant',)
        updateMsg(msg._id, result);
      },
      succeeded(message: string) {
        const result = buildChatMessage(<ToolMessage status='success' content={`${message}`} />, 'card', 'assistant',)
        updateMsg(msg._id, result);
      },
      failed(error: string) {
        const result = buildChatMessage(<ToolMessage status='failed' content={`${error}`} />, 'card', 'assistant',)
        updateMsg(msg._id, result);
      }
    }
  }

  context.current = {
    platform: PLATFORM,
    plugins,
    plugin,
    messages,
    replies,
    loading,
    typing,
    setPlugin,
    setPlugins,
    appendMsg,
    resetList,
    setTyping,
    prependMsgs,
    updateMsg,
    deleteMsg,
    sendMsg,
    quickReply,
    text,
    setText,
    chat: chatByModel,
    completions,
    user,
    docType,
    mode,
    setMode,
    mute,
    setMute,
    model,
    setModel,
    dataAsContext,
    setDataAsContext,
    dataContext,
    setDataContext,
    tools,
    agentTools,
    colAgents,
    setAgentTools,
    setAgentTool,
    setColAgent,
    setColAgents,
    newChat,
    status,
    setStatus,
    showMessage
  };

  useEffect(() => {
    plugin.context = context.current;
    if (!plugin) {
      setReplies([]);
      return;
    }
    const list = plugin.quickReplies('');
    if (list) {
      setReplies(list);
    }
  }, [plugin, colAgents]);

  useEffect(() => {
    // if (!plugin.render) {
    loadMessages();
    // }
    plugin.context = context.current;
    if (plugin.onLoad) {
      plugin.onLoad();

    }

  }, [plugin]);

  useEffect(() => {
    if (plugins) {
      plugins.forEach((plg) => {
        plg.context = context.current;
      })
    }
  }, [context.current]);

  useEffect(() => {
    subscribeMessage()
    return () => {
      unsubscribe();
    }
  }, [subscribeMessage]);

  useEffect(() => {
    setConversationId(uuid())
  }, [plugin, model])

  useEffect(() => {
    loadAgents();
  }, [])

  return (
    <ChatContext.Provider value={context.current}>
      {children}
    </ChatContext.Provider>
  );
};

export { ChatContext, ChatProvider };
