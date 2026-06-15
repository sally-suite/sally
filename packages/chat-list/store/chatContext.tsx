import useMessages from 'chat-list/hook/useMesssages';
import {
  ChatState,
  DocType,
  IChatPlugin,
  IChatStatus,
  IPreview,
  ModeType,
  SiegeTask,
} from 'chat-list/types/plugin';
import { ChatMessageType, ChatMessageWithoutId, IChatMessage } from 'chat-list/types/message';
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
} from 'chat-list/types/chat';
import { UserContext } from 'chat-list/store/userContext';
import { chat, completions } from 'chat-list/service/message';
import { buildChatMessage, normalizeText } from 'chat-list/utils/chat';
import { extractMentions, platform, removeMentions, sleep, uuid } from 'chat-list/utils';
import CardPriacy from 'chat-list/components/card-privacy';
import { getUserPrivacyState } from 'chat-list/service/users';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { publish, subscribe, unsubscribe } from 'chat-list/msb/public';
import { parseDocuments, parseImage, formatFileSize } from 'chat-list/utils/file';
import { getProjectFileService } from 'chat-list/service/file';
import { logEvent, pageView } from 'chat-list/service/log';
import useModel from 'chat-list/hook/useModel';
import useProject from 'chat-list/hook/useProject';
import toolMap from 'chat-list/tools';
import useAgentTools from 'chat-list/hook/useAgentTools';
import CardMute from 'chat-list/components/card-mute';
import userApi from '@api/user';
import CustomAgent from 'chat-list/plugins/custom';
import { IAgent } from 'chat-list/types/agent';
import ToolMessage from 'chat-list/components/tool-message';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import usePrompts from 'chat-list/hook/usePrompts';
import imageStore from 'chat-list/utils/image';
import { initDB, saveSession } from 'chat-list/service/history';
import Thinking from 'chat-list/components/thinking-message';
import { MCPRegistry } from 'chat-list/mcp';
import { SHOW_PRIVATE_STATE, SHEET_CHAT_SITE } from 'chat-list/config/site';
import { GATEWAY_URL } from 'chat-list/config/mcp';

const memStore = {
  privateState: false
};
const MCP_SERVER_CONFIG_KEY = 'mcp-server-config';
const ChatContext = createContext<Partial<ChatState>>({
  platform: 'office',
  text: '',
  placeholder: '',
  loading: false,
  typing: false,
  status: 'done',
  plugins: [],
  messages: [],
  plugin: null,
  replies: [],
  mode: {},
  mute: false,
  model: DEFAULT_MODEL,
  dataAsContext: true,
  dataContext: '',
  tools: [],
  preview: null,
  currentProject: null,
  projects: [],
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
  const PLATFORM = platform();
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const { user, setUserState, updatePoints, setOpenLogin } = useContext(UserContext);
  const [plugins, setPlugins] = useState(insidePlugins);
  const tools = toolMap[docType];

  const [plugin, setPlugin] = useState<IChatPlugin>(plugins[0]);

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
  const context = useRef<ChatState>(null);
  const { value: mode, setValue: setMode } = useLocalStore<{ [x: string]: ModeType }>('sally-chat-mode', {});
  const [mute, setMute] = useState(false);
  const { model, setModel, provider, setProvider, setApiKey, setBaseUrl, getApiKey, getBaseUrl, enableThinking, setEnableThinking } = useModel();
  const { currentProject, setCurrentProject, projects, setProjects, loading: projectsLoading } = useProject();
  const { prompts, loadPrompts } = usePrompts(docType);
  const { value: dataAsContext, setValue: setDataAsContext } = useLocalStore<boolean>('sheet-chat-data-context', true);
  const [dataContext, setDataContext] = useState('');
  const { agentTools, colAgents, setAgentTools, setAgentTool, setColAgent, setColAgents } = useAgentTools(plugin, plugins, docType, tools);
  const [replies, setReplies] = useState([]);
  const [fileList, setFileList] = useState<File[]>([]);
  const [status, setStatus] = useState<IChatStatus>('done');
  const [placeholder, setPlaceholder] = useState('');
  const [preview, setPreview] = useState<IPreview>(null);
  const [tasks, setTasks] = useState<SiegeTask[]>(getLocalStore('siege-tasks') || []);

  // MCP Integration
  const [mcpGatewayUrl, setMCPGatewayUrl] = useState(GATEWAY_URL);
  const mcpRegistryRef = useRef<MCPRegistry | null>(null);

  const applyStoredMCPAuthHeaders = useCallback((registry: MCPRegistry | null) => {
    if (!registry || typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(MCP_SERVER_CONFIG_KEY);
      const configs = raw ? JSON.parse(raw) : {};
      Object.entries(configs || {}).forEach(([serverId, conf]: [string, any]) => {
        if (!serverId) return;
        // backward compatible: { headerName, secret } and new shape { server }
        const serverConf = conf?.server || conf;
        if (!serverConf?.secret) return;
        let headerName = String(serverConf.headerName || 'authorization').trim();
        if (/^apikey$/i.test(headerName) || /^x-apikey$/i.test(headerName)) {
          headerName = 'x-api-key';
        }
        let headerValue = String(serverConf.secret || '').trim();
        if (!headerValue) return;
        if (headerName.toLowerCase() === 'authorization' && !/^bearer\s+/i.test(headerValue)) {
          headerValue = `Bearer ${headerValue}`;
        }
        registry.setServerAuthHeaders(serverId, { [headerName]: headerValue });
      });
    } catch (err) {
      console.warn('[ChatContext] Failed to restore MCP auth headers from localStorage:', err);
    }
  }, []);

  // Initialize registry once (or when url changes)
  if (!mcpRegistryRef.current || mcpRegistryRef.current.client['url'] !== mcpGatewayUrl) {
    if (mcpRegistryRef.current) {
      mcpRegistryRef.current.disconnect();
    }
    mcpRegistryRef.current = new MCPRegistry(mcpGatewayUrl, { proxyBaseUrl: SHEET_CHAT_SITE || undefined });
    applyStoredMCPAuthHeaders(mcpRegistryRef.current);
  }

  const addUserMCPServer = useCallback(async (config: { name: string; description?: string; tag?: string; locale?: string | null; url: string }) => {
    if (!mcpRegistryRef.current) return null;
    const server = await mcpRegistryRef.current.addUserServer(config);
    // Apply any stored auth for this server ID
    applyStoredMCPAuthHeaders(mcpRegistryRef.current);
    return server;
  }, [applyStoredMCPAuthHeaders]);

  const removeUserMCPServer = useCallback(async (serverId: string) => {
    await mcpRegistryRef.current?.removeUserServer(serverId);
  }, []);

  // const handleAt = useCallback(
  //   (text: string, messages: any) => {
  //     const input = text.trimEnd().replace(/^[@/]/g, '');
  //     // const command = extractCommand(text);
  //     const result = findPlugin(plugins, input);
  //     if (result.exact) {
  //       if (plugin && plugin.action === result.plugin.action) {
  //         return true;
  //       }
  //       if (plugin) {
  //         (plugin as any)['messages'] = messages;
  //       }
  //       const msgs = (result.plugin as any)['messages'];
  //       if (msgs) {
  //         resetList(msgs);
  //       } else {
  //         resetList([]);
  //       }
  //       // if exact match set default prompt
  //       pageView(result.plugin.action);
  //       setPlugin(result.plugin as IChatPlugin);

  //       return true;
  //     }
  //     return false;
  //   }, [plugin, plugins]);

  const checkPrivacyState = useCallback(async () => {
    if (!SHOW_PRIVATE_STATE) {
      return true;
    }
    const privacyState = await getUserPrivacyState();
    if (!privacyState) {
      const msg = buildChatMessage(
        <CardPriacy
          onConfirm={() => {
            newChat();
          }}
        />,
        'card',
        'system'
      );
      appendMsg(msg);
    }
    return privacyState;
  }, []);

  const checkAuth = useCallback(async () => {
    if (!user.isAuthenticated) {
      setOpenLogin(true);
      return false;
    }
    return true;

  }, [user?.isAuthenticated]);

  const checkState = async () => {
    setLoading(true);
    await checkPrivacyState();
    setLoading(false);
  };

  const newChat = () => {
    resetList([]);
    imageStore.clear();
    try {
      plugins.forEach((plg) => {
        plg.memory = [];
        plg.conversationId = uuid();
        plugin.stop();
      });
      plugin.stop();
      setTasks([]);
      setLocalStore('siege-tasks', null);
    } catch (e) {
      console.log(e);
    }
  };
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
    let currentProgress = 0;
    const id = uuid();
    const msg: ChatMessageWithoutId = {
      _id: id,
      type: 'progress',
      content: 0,
      position: 'right',
      role: 'user',
    };
    appendMsg(msg);

    const timer = setInterval(() => {
      if (currentProgress < 90) {
        currentProgress += Math.random() * 2 + 1;
        if (currentProgress > 90) currentProgress = 90;
        const update: ChatMessageWithoutId = {
          type: 'progress',
          content: Math.floor(currentProgress),
          position: 'right',
          role: 'user',
        };
        updateMsg(id, update);
      }
    }, 500);

    return (value: number) => {
      if (value >= 100) {
        if (timer) clearInterval(timer);
        const update: ChatMessageWithoutId = {
          type: 'progress',
          content: 100,
          position: 'right',
          role: 'user',
        };
        updateMsg(id, update);
        setTimeout(() => {
          deleteMsg(id);
        }, 500);
        return;
      }
      if (value > currentProgress) {
        currentProgress = value;
        const update: ChatMessageWithoutId = {
          type: 'progress',
          content: Math.floor(currentProgress),
          position: 'right',
          role: 'user',
        };
        updateMsg(id, update);
      }
    };
  };

  const sendMsg = useCallback(async (message: IChatMessage) => {
    if (!message.role || message.role === 'user') {
      // role is null or role is user
      const privacyState = await checkPrivacyState();
      if (!privacyState) {
        return;
      }
      const isAuth = await checkAuth();
      if (!isAuth) {
        return;
      }
      const { type, content } = message;
      const text = content as string;
      if (type === 'text' && text) {
        if (text === '/') {
          const home = plugins.find((p) => p.action === plugins[0].action);
          setPlugin(home);
          resetList([]);
          // showIntro(home);
          return;
        }

        // if (text.startsWith('@') || text.startsWith('/')) {
        //   const pass = handleAt(text, messages);
        //   if (pass) {
        //     return;
        //   }
        // }

        if (dataContext) {
          message.context = dataContext;
          setDataContext('');
        }
        appendMsg(message);

      } else if (type === 'file') {
        // Upload files to project-scoped file service; inject metadata as context hint.
        // Images are still converted to base64 for vision-capable models.
        const progress = showProgress();
        const uploadedMetas: { path: string; fileName: string; fileType: string; size: number }[] = [];
        const imageParts = [];
        const fs = getProjectFileService();

        for (let i = 0; i < message.files.length; i++) {
          const file = message.files[i];
          if (file.type.startsWith('image/')) {
            // Keep image as base64 for multimodal models
            const imgMarkdown = await parseImage(file);
            imageParts.push(imgMarkdown);
          } else if (fs) {
            const path = `/${file.name}`;
            await fs.writeBinary(path, file);
            uploadedMetas.push({ path, fileName: file.name, fileType: file.type, size: file.size });
          }
          await sleep(100);
          progress(((i + 1) / message.files.length) * 100);
        }

        // Build display content and context hint
        const fileLines = [
          ...imageParts,
          ...uploadedMetas.map(m => `📎 ${m.fileName} (${formatFileSize(m.size)})`)
        ];
        message.content = fileLines.join('\n') || '';
        message.text = message.content;

        if (uploadedMetas.length > 0) {
          const hint = uploadedMetas
            .map(m => `- path: ${m.path} | name: ${m.fileName} | type: ${m.fileType} | size: ${formatFileSize(m.size)}`)
            .join('\n');
          message.context = `Uploaded files to document library:
Use \`file <path>\` to read file content (--lines <N|S-E>, --tail <N>, --grep <pattern>).
Pass file paths to tools that need them (e.g. python_interpreter input_file_paths):
${hint}`;
        }
        appendMsg(message);
      } else if (type === 'parts') {
        // Mixed: text + files
        const progress = showProgress();
        const uploadedMetas: { path: string; fileName: string; fileType: string; size: number }[] = [];
        const imageParts = [];
        const fs = getProjectFileService();

        for (let i = 0; i < message.files.length; i++) {
          const file = message.files[i];
          if (file.type.startsWith('image/')) {
            const imgMarkdown = await parseImage(file);
            imageParts.push(imgMarkdown);
          } else if (fs) {
            const path = `/${file.name}`;
            await fs.writeBinary(path, file);
            uploadedMetas.push({ path, fileName: file.name, fileType: file.type, size: file.size });
          }
          await sleep(100);
          progress(((i + 1) / message.files.length) * 100);
        }
        console.log('uploadedMetas', uploadedMetas);
        const text = message.text || '';
        const fileLines = [
          ...imageParts,
          ...uploadedMetas.map(m => `📎 ${m.fileName} (${formatFileSize(m.size)})`)
        ];
        message.content = fileLines.length > 0
          ? `${fileLines.join('\n')}\n\n${text}`.trim()
          : text;

        if (uploadedMetas.length > 0) {
          const hint = uploadedMetas
            .map(m => `- path: ${m.path} | name: ${m.fileName} | type: ${m.fileType} | size: ${formatFileSize(m.size)}`)
            .join('\n');
          message.context = `Uploaded files to document library:
Use \`file <path>\` to read file content (--lines <N|S-E>, --tail <N>, --grep <pattern>).
Pass file paths to tools that need them (e.g. python_interpreter input_file_paths):
${hint}`;
        }
        appendMsg(message);
      } else {
        appendMsg(message);
      }
    }
    setTimeout(() => {
      publish(message);
    }, 0);

  }, [model, plugins, dataContext, user]);


  const subscribeMessage = useCallback(() => {
    if (!context.current) {
      return;
    }
    // subscribe all message from assistant
    subscribe((message) => {

      appendMsg(message);
    }, {
      sender: user.email,
      mentions: [],
      role: 'assistant'
    });
    // current plugin subscribe message from user,no mention
    subscribe(async (message) => {
      try {
        setTyping(true);
        // const { appendMsg } = this.context;
        if (mute) {
          appendMsg(buildChatMessage(<CardMute message={message} onContinue={() => {
            setMute(false);
            sendMsg(message);
          }} />, 'card'));
          return;
        }
        if (typeof message.content === 'string' && message.content.startsWith('@')) {
          message.mentions = extractMentions(message.content);
          message.content = removeMentions(message.content);
          message.text = message.content;
        }
        await plugin.onReceive(message);

        // check points, if points < 0, show message to user
      } catch (e) {
        console.error(e);
        logEvent('exception', {
          'agent': plugin.action,
          'message': e.message,
        });
        if (e.code === 401) {
          setUserState({
            isAuthenticated: false
          });
        } else if (e.message) {
          appendMsg(buildChatMessage(`${e.message}`, 'text'));
        }

      } finally {
        setTyping(false);
      }

    }, {
      sender: plugin.action,
      mentions: [],
      role: 'user'
    });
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
  }, [plugin, model]);

  const chatByModel = useCallback(async (args: IChatBody, callback: any) => {

    args.model = args.model || model;
    args.agent = plugin.action;
    // args.temperature = typeof args.temperature === 'undefined' ? 0.7 : args.temperature;
    // args.top_p = typeof args.top_p === 'undefined' ? 0.9 : args.top_p;
    // args.max_tokens = typeof args.max_tokens === 'undefined' ? 1024 : args.max_tokens;
    const result = await chat(args, (done: boolean, result: IChatResult, stop: () => void) => {
      if (result.content) {
        result.content = normalizeText(result.content);
      }
      callback?.(done, result, stop);
    });
    if (result.content) {
      result.content = normalizeText(result.content);
    }
    return result;
  }, [model, plugin]);

  const loadAgents = async () => {

    try {
      const list = await userApi.getAgents({
        email: user.email,
        type: docType,
      });
      if (list && list.length > 0) {
        const customAgents = list.map((agent: IAgent) => {
          return new CustomAgent(agent);
        });
        const allPlugins = insidePlugins.concat(customAgents);
        setPlugins(allPlugins);
      } else {
        setPlugins([...insidePlugins]);
      }

    } catch (e) {
      console.log(e);
    }
  };

  const showMessage = (message: string | React.ReactNode, role: 'tool' | 'assistant' | 'thinking' = 'tool', type: ChatMessageType = 'text') => {
    if (role === 'thinking') {
      const startTime = Date.now();
      const msg = buildChatMessage(<Thinking status='running' content={`${message}`} startTime={startTime} />, 'card', 'assistant');
      appendMsg(msg);
      return {
        delete() {
          deleteMsg(msg._id);
        },
        update(message: string) {
          const result = buildChatMessage(<Thinking status='running' content={`${message}`} startTime={startTime} />, 'card', 'assistant',);
          result._id = msg._id;
          updateMsg(msg._id, result);
        },
        succeeded(message: string) {
          const endTime = Date.now();
          const duration = ((endTime - startTime) / 1000).toFixed(0) + 's';
          const result = buildChatMessage(<Thinking status='success' content={`${message}`} time={duration} />, 'card', 'assistant',);
          result._id = msg._id;
          updateMsg(msg._id, result);
        },
        failed(error: string) {
          const endTime = Date.now();
          const duration = ((endTime - startTime) / 1000).toFixed(0) + 's';
          const result = buildChatMessage(<Thinking status='failed' content={`${error}`} time={duration} />, 'card', 'assistant',);
          result._id = msg._id;
          updateMsg(msg._id, result);
        }
      };
    } else if (role === 'tool') {
      const msg = buildChatMessage('', 'tool', 'assistant', undefined, undefined, undefined, { status: 'running', text: `${message}` });
      appendMsg(msg);
      return {
        delete() {
          deleteMsg(msg._id);
        },
        update(message: string) {
          updateMsg(msg._id, buildChatMessage('', 'tool', 'assistant', undefined, undefined, undefined, { status: 'running', text: `${message}` }));
        },
        succeeded(message: string) {
          updateMsg(msg._id, buildChatMessage('', 'tool', 'assistant', undefined, undefined, undefined, { status: 'success', text: `${message}` }));
        },
        failed(error: string) {
          updateMsg(msg._id, buildChatMessage('', 'tool', 'assistant', undefined, undefined, undefined, { status: 'failed', text: `${error}` }));
        }
      };
    } else if (role === 'assistant') {
      const msg = buildChatMessage(message, type, 'assistant');
      let isAppend = false;
      if (!message) {
        isAppend = false;
        setTyping(true);
      } else {
        isAppend = true;
        appendMsg(msg);
      }
      return {
        delete() {
          deleteMsg(msg._id);
        },
        update(message: string | React.ReactNode) {
          // msg.content = message;
          if (isAppend) {
            const result = buildChatMessage(message, type, 'assistant',);
            result._id = msg._id;
            updateMsg(msg._id, result);
          } else {
            isAppend = true;
            const result = buildChatMessage(message, type, 'assistant',);
            result._id = msg._id;
            appendMsg(msg);
          }
        }
      };
    }

  };

  const setAgentMode = (agent: string, modeType: ModeType) => {
    setMode({
      ...mode,
      [agent]: modeType
    });
  };

  const saveChatHistory = async () => {
    try {
      await initDB(docType)
      if (messages.length > 0) {
        // store session to index db
        const session = {
          id: plugin.conversationId,
          model,
          input: messages[0].content,
          messages: messages.filter(msg => msg.type !== 'card'),
          memory: plugin.memory,
          images: imageStore.values(),
          tasks: getLocalStore('siege-tasks') || [],
          agent: plugin.action,
          createdAt: new Date().toISOString(),
          projectId: currentProject?.id,
        }
        saveSession(session);
      }
    } catch (e) {
      console.log(e);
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
    placeholder,
    setPlaceholder,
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
    setMode: setAgentMode,
    mute,
    setMute,
    model,
    setModel,
    provider,
    setProvider,
    setApiKey,
    setBaseUrl,
    getApiKey,
    getBaseUrl,
    enableThinking,
    setEnableThinking,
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
    showMessage,
    fileList,
    setFileList,
    preview,
    setPreview,
    loadAgents,
    prompts,
    loadPrompts,
    mcpRegistry: mcpRegistryRef.current,
    setMCPGatewayUrl,
    addUserMCPServer,
    removeUserMCPServer,
    tasks,
    setTasks,
    currentProject,
    setCurrentProject,
    projects,
    setProjects,
    projectsLoading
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
    const placeholder = plugin.placeholder || plugin.description;
    if (placeholder) {
      setPlaceholder(placeholder);
    }

    // if (plugin.tools && plugin.tools.length > 0) {
    //   plugin.tools = plugin.tools.filter(name => tools.some(tool => tool.name == name));
    //   const list = plugin.tools.map((id) => {
    //     return {
    //       id,
    //       name: id,
    //       enable: true
    //     };
    //   });

    //   setAgentTools(list);
    // } else {
    //   setAgentTools([]);
    // }

  }, [plugin]);

  useEffect(() => {
    plugin.context = context.current;
    if (plugin.onLoad) {
      plugin.onLoad();
    }
  }, [plugin]);

  useEffect(() => {
    if (plugins) {
      plugins.forEach((plg) => {
        plg.context = context.current;
      });
    }
  }, [context.current]);

  useEffect(() => {
    subscribeMessage();
    return () => {
      unsubscribe();
    };
  }, [subscribeMessage]);


  useEffect(() => {
    if (!user.isAuthenticated) {
      return;
    }
    loadAgents();
  }, [user.isAuthenticated]);

  useEffect(() => {

    if (memStore.privateState) {
      return;
    }
    memStore.privateState = true;
    checkState();
  }, [plugin]);

  useEffect(() => {
    setLocalStore('siege-tasks', tasks);
  }, [tasks]);

  useEffect(() => {

    saveChatHistory();

  }, [messages, plugin, model]);

  // MCP Connection Effect (HTTP JSON-RPC)
  useEffect(() => {
    const registry = mcpRegistryRef.current;
    if (!registry) {
      return;
    }
    applyStoredMCPAuthHeaders(registry);
    registry.connect().catch(err => {
      console.warn('[ChatContext] Failed to connect to MCP Gateway:', err);
    });
    return () => {
      registry.disconnect();
    };
  }, [mcpGatewayUrl, applyStoredMCPAuthHeaders]);

  // console.log('agent_tools', agentTools)

  return (
    <ChatContext.Provider value={context.current}>
      {children}
    </ChatContext.Provider>
  );
};

export { ChatContext, ChatProvider };
