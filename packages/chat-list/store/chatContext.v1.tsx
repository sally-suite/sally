import useMessages from 'chat-list/hook/useMesssages'
import {
  DocType,
  IChatPlugin,
  IModelConfig,
  Platform,
} from 'chat-list/types/plugin';
import { ChatMessageWithoutId, IChatMessage, QuickReplyItem } from 'chat-list/types/message';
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
  IChatResult,
  ICompletionsBody,
  IMessageBody,
  Role,
} from 'chat-list/types/chat';
import { useQuickReplies } from 'chat-list/hook/useQuickReply';
import { UserContext } from 'chat-list/store/userContext';
import {
  buildChatMessages,
  buildPluginFunctions,
} from 'chat-list/service/chat';
import { chat, completions } from 'chat-list/service/message';
import { buildChatMessage } from 'chat-list/utils/chat';
import { absolute, extractCommand, extractMentions, platform, removeMentions, template } from 'chat-list/utils';
import { GPT_LIMIT_NUM } from 'chat-list/config/constant';
import { IUserState } from 'chat-list/types/user';
import CardPriacy from 'chat-list/components/card-privacy';
import { getUserPrivacyState } from 'chat-list/service/users';
import useLocalStore from 'chat-list/hook/useLocalStore';

const PLATFORM = platform();


export type ChatState = {
  platform: Platform;
  text: string;
  loading: boolean;
  typing: boolean;
  plugins: IChatPlugin[];
  plugin: IChatPlugin;
  setPlugin?: (plugin: IChatPlugin) => void;
  messages: IChatMessage[];
  replies: QuickReplyItem[];
  quickReply: (item: QuickReplyItem, index: number) => void;
  appendMsg: (message: IChatMessage) => void;
  setTyping: (typing: boolean) => void;
  prependMsgs: (messages: IChatMessage[]) => void;
  updateMsg: (messageId: string, messages: ChatMessageWithoutId) => void;
  // sendMsg: (type: 'text' | 'card', content: string | React.ReactNode, role?: Role) => void;
  sendMsg: (message: IChatMessage) => void;
  setText: (content: string) => void;
  chat: (body: IChatBody) => Promise<IChatResult>;
  completions?: (body: ICompletionsBody) => Promise<string>;
  user: IUserState;
  docType?: DocType;
  mode: 'plugin' | 'chat';
  setMode?: (mode: 'plugin' | 'chat') => void;
};

const ChatContext = createContext<Partial<ChatState>>({
  platform: PLATFORM,
  text: '',
  loading: false,
  typing: false,
  plugins: [],
  messages: [],
  plugin: null,
  replies: [],
  mode: 'plugin',
});


const ChatProvider = ({
  docType,
  plugins,
  children,
}: {
  docType: DocType;
  plugins: IChatPlugin[];
  children: React.ReactNode;
}) => {
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const { user } = useContext(UserContext);
  const [plugin, setPlugin] = useState<IChatPlugin>(
    plugins.find((p) => p.action === '/')
  );
  const {
    messages,
    appendMsg,
    setTyping: setBotTyping,
    prependMsgs,
    updateMsg,
    resetList,
  } = useMessages([]);
  const [typing, setInputTyping] = useState(false);
  // const { response, typing, streaming, submit, abort } = useChat();
  const context = useRef<ChatState>(null);
  const { value: mode, setValue: setMode } = useLocalStore(
    'sheet-chat-mode',
    'plugin'
  );
  const { replies } = useQuickReplies(plugin, text, typing);

  const setTyping = useCallback((typeing: boolean) => {
    setBotTyping(typeing);
    setInputTyping(typeing);
  }, [setBotTyping, setInputTyping])

  const chatComplete = useCallback(async (messages: IMessageBody[], config: IModelConfig) => {
    const result = await chat({
      messages,
      temperature: config.temperature || 0,
    });
    const msg = buildChatMessage(result?.content);
    let newMsg = msg;
    if (plugin && plugin.transfer) {
      newMsg = await plugin.transfer(msg);
      if (newMsg) {
        appendMsg(newMsg);
      }
    } else {
      appendMsg(newMsg);
    }
    if (plugin && plugin.onSend) {
      plugin.onSend(newMsg);
    }
  }, [plugin]);

  const showIntro = useCallback((plugin: IChatPlugin) => {
    if (plugin.introduce) {
      setTyping(true);
      setTimeout(() => {
        setTyping(false);
        if (typeof plugin.introduce === 'string') {
          appendMsg(buildChatMessage(plugin.introduce));
        } else {
          appendMsg(buildChatMessage(plugin.introduce(), 'card'));
        }
      }, 500);
    }
  }, [setTyping]);

  const handleSlash = useCallback(
    (text: string, messages: any) => {
      const command = extractCommand(text);
      const result = findPlugin(plugins, command);
      if (result.exact || result.plugin) {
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
          showIntro(result.plugin);
        }
        // if exact match set default prompt
        setPlugin(result.plugin as IChatPlugin);

        if (result.plugin.onLoad) {
          result.plugin.onLoad();
        }
        return true;
      }
      return false;
    }, [plugins])
  const handleNoPlugin = useCallback(async (sentMessage: IChatMessage, messages: any, mode: string) => {
    // const sentMessage: IChatMessage = buildChatMessage(text, 'text', 'user');
    const text = sentMessage.content as string;
    // no plugin ,chat with GPT
    setTyping(true);
    const msgs = await buildChatMessages(
      messages,
      'user',
      text,
      `You are Sally, user's assistant. Help the user to call the appropriate functions, if there are no appropriate functions, you don't have to call them, output your answer with markdown format.`
    );
    // add use intent analyze here
    if (mode === 'plugin') {

      const functions = buildPluginFunctions(plugins);
      const result = await chat({
        messages: msgs,
        temperature: 0.7,
        functions,
      });
      if (result.function_call) {
        const name = result.function_call.name;
        const plg = plugins.find((p) => p.action === name);
        if (plg) {
          plg.context = context.current;
          appendMsg(
            buildChatMessage(
              `Plugin \`${plg.action}\` handle your request`,
              'text',
              'system'
            )
          );
          setTyping(true);
          // const args = JSON.parse(result.function_call.arguments);
          await plg.onReceive(sentMessage);
        } else {
          appendMsg(buildChatMessage(result.content));
        }
      } else {
        appendMsg(buildChatMessage(result.content));
      }
    } else {
      await chatComplete(msgs, { temperature: 0.7 });
    }
    setTyping(false);

  }, [])

  const handleWithPlugin = useCallback(async (sentMessage: IChatMessage, messages: any) => {

    setTyping(true);
    if (plugin.onReceive) {
      await plugin.onReceive(sentMessage);
    } else {
      if (plugin.model) {
        let config = null;
        if (typeof plugin.model === 'function') {
          config = await plugin.model();
        } else {
          config = plugin.model;
        }
        const msgs = await buildChatMessages(messages, 'user', text, config.prompt);
        await chatComplete(msgs, config);
      }
    }
    setTyping(false);
  }, [plugin])

  const handelWithMentions = useCallback(async (message: IChatMessage, mentions: string[], messages: any) => {
    // if there is none plugin ,use that plugin handle request
    // if there are two or more plugins ,build function_call by these plugins
    if (mentions.length <= 0) {
      return false;
    }
    setTyping(true);

    const text = message.content as string;
    const plgs = plugins.filter((p) => mentions.includes(p.action));
    if (plgs.length == 1) {

      const textWithNoMetion = removeMentions(text);
      plgs[0].context = context.current;
      await plgs[0].onReceive(buildChatMessage(textWithNoMetion, 'text', message.role, message?.from, message?.mentions))
    } else {
      const sentMessage: IChatMessage = buildChatMessage(text, 'text', message.role, message?.from, message?.mentions);
      const msgs = await buildChatMessages(
        messages,
        'user',
        text,
        `You are Sally, user's assistant. Help the user to call the appropriate functions, if there are no appropriate functions, you don't have to call them, output your answer with markdown format.`
      );
      const functions = buildPluginFunctions(plgs);
      const result = await chat({
        messages: msgs,
        temperature: 0.7,
        functions,
      });
      if (result.function_call) {
        const name = result.function_call.name;
        const plg = plugins.find((p) => p.name === name);
        if (plg) {
          plg.context = context.current;
          appendMsg(
            buildChatMessage(
              `Plugin \`${plg.action}\` handle your request`,
              'text',
              'system'
            )
          );
          // setTyping(true);
          // const args = JSON.parse(result.function_call.arguments);
          await plg.onReceive(sentMessage);
        } else {
          appendMsg(buildChatMessage(result.content));
        }
      } else {
        appendMsg(buildChatMessage(result.content));
      }
    }
    setTyping(false);
    return true;

  }, [setTyping])

  const sendMsg = useCallback(async (sentMessage: IChatMessage) => {
    // role is assistant
    const { role, type, content: val } = sentMessage;

    if (role === 'assistant') {
      try {
        appendMsg(sentMessage);
        if (type == 'text') {
          const text = val as string;
          const mentions: string[] = extractMentions(text);
          if (mentions.length > 0) {
            await handelWithMentions(sentMessage, mentions, messages);
          }
        }
      } catch (err) {
        const error = typeof err === 'string' ? err : err.message;
        appendMsg(buildChatMessage(`Sorry! there is an error:${error}}`, 'text', 'assistant'));
      }
      return;
    }

    // role is null or role is user
    const privacyState = await checkPrivacyState();
    if (!privacyState) {
      return;
    }

    const text = val as string;
    if (type === 'text' && text) {
      if (text === '/') {
        setPlugin(plugins.find((p) => p.action === '/'));
        resetList([]);
        return;
      }
      if (text.startsWith('/')) {
        const pass = handleSlash(text, messages);
        if (pass) {
          return;
        }
      }
      appendMsg(sentMessage);
      try {
        // if there are metions, hightest priority
        const mentions: string[] = extractMentions(text);
        if (mentions.length > 0) {
          await handelWithMentions(sentMessage, mentions, messages);
          return;
        }

        // no mention 
        if (!plugin) {
          // no plugin ,chat with GPT
          await handleNoPlugin(sentMessage, messages, mode);
        } else {
          await handleWithPlugin(sentMessage, messages);
        }
      } catch (err) {
        const error = typeof err === 'string' ? err : err.message;
        appendMsg(buildChatMessage(`Sorry! there is an error:${error}}`, 'text', 'assistant'));
      }
    }
  }, [plugin, messages, handleWithPlugin, handleNoPlugin, handelWithMentions]);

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
      'system'
    );

    await checkPrivacyState();
    prependMsgs([message]);
    setLoading(false);
  }, [plugin, checkPrivacyState, prependMsgs]);

  const quickReply = useCallback((item: any) => {
    if (item.action === 'abort') {
      if (typing) {
        setTyping(false);
        setInputTyping(false);
      }
      // abort();
      return;
    }
    if (plugin) {
      plugin.onQuickReply(item);
    }
  }, [plugin, typing, setTyping, setInputTyping]);

  const checkUserState = useCallback(async () => {
    const { state, email, version, gpt, exp, gptLimit, noApiKey } = user;

    if (state == 'free' && gptLimit > GPT_LIMIT_NUM) {
      appendMsg(
        buildChatMessage(
          <p className="p-2">
            You have reached the limit of 10 GPT-3.5 requests. Please upgrade
            your plan to continue.{' '}
            <a
              className="link"
              target="_blank"
              href={absolute('/#pricing')}
              rel="noreferrer"
            >
              Price and Plan
            </a>
          </p>,
          'card'
        )
      );
    } else if (state == 'paid' && gpt == 0 && noApiKey) {
      appendMsg(
        buildChatMessage(
          `Sorry! You have not set your API key. Please set your OpenAI key.`
        )
      );
    }
  }, [user]);

  context.current = {
    platform: PLATFORM,
    plugins,
    plugin,
    messages,
    replies,
    loading,
    typing,
    setPlugin,
    appendMsg,
    setTyping,
    prependMsgs,
    updateMsg,
    sendMsg,
    quickReply,
    text,
    setText,
    chat,
    completions,
    user,
    docType,
    mode,
    setMode,
  };
  useEffect(() => {
    loadMessages();
  }, []);

  useEffect(() => {
    if (plugin) {
      plugin.context = context.current;
    }
  }, [context.current]);

  useEffect(() => {
    checkUserState();
  }, []);
  return (
    <ChatContext.Provider value={context.current}>
      {children}
    </ChatContext.Provider>
  );
};

export { ChatContext, ChatProvider };
