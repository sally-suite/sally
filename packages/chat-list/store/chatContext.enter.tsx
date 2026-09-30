import useMessages from 'chat-list/hook/useMesssages';
import {
  ChatState,
  DataContextItem,
  DocType,
  IChatPlugin,
  IChatStatus,
  IPreview,
  ModeType,
  SiegeTask,
} from 'chat-list/types/plugin';
import { ChatMessageType, ChatMessageWithoutId, IChatMessage, ToolMessageMeta } from 'chat-list/types/message';
import { useChatTree } from 'chat-list/hook/useChatTree';
import { IChatTree, IChatTreeSnapshot } from 'chat-list/types/tree';
import { serializeTree } from 'chat-list/utils/tree';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  IChatBody,
  IChatResult,
  IMessageBody,
} from 'chat-list/types/chat';
import { UserContext } from 'chat-list/store/userContext';
import { chat, completions } from 'chat-list/service/message';
import { buildChatMessage, normalizeText } from 'chat-list/utils/chat';
import { extractMentions, platform, removeMentions, sleep, uuid } from 'chat-list/utils';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { publish, subscribe, unsubscribe } from 'chat-list/msb/public';
import { parseImage, formatFileSize } from 'chat-list/utils/file';
import { getProjectFileService } from 'chat-list/service/file';
import { logEvent } from 'chat-list/service/log';
import useModel from 'chat-list/hook/useModel';
import useProject from 'chat-list/hook/useProject';
import toolMap from 'chat-list/tools';
import useAgentTools from 'chat-list/hook/useAgentTools';
import CardMute from 'chat-list/components/card-mute';
import userApi from '@api/user';
import api from '@api/index';
import CustomAgent from 'chat-list/plugins/custom';
import { applyBuiltinOverrides } from 'chat-list/plugins/override';
import { IAgent } from 'chat-list/types/agent';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import usePrompts from 'chat-list/hook/usePrompts';
import imageStore from 'chat-list/utils/image';
import { initDB, saveSession } from 'chat-list/service/session';
import { getDocInfo } from 'chat-list/service/doc-info';
import Thinking from 'chat-list/components/thinking-message';
import { MCPRegistry } from 'chat-list/mcp';
import { SHEET_CHAT_SITE, MCP_GATEWAY_URL } from 'chat-list/config/site';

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
  dataContextItems: [],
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
  const [plugins, setPlugins] = useState([]);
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
  const { currentProject, setCurrentProject, projects, setProjects, loading: projectsLoading, loadProjects } = useProject();
  const { prompts, loadPrompts } = usePrompts(docType);
  const { value: dataAsContext, setValue: setDataAsContext } = useLocalStore<boolean>('sheet-chat-data-context', true);
  const [dataContextItems, setDataContextItems] = useState<DataContextItem[]>([]);

  // 按 type+data 组合键去重合并：同 (type, data) 替换，不同键追加保留。
  // 去重键 = type + JSON.stringify(data)
  const mergeDataContextItems = useCallback((newItems: DataContextItem[]) => {
    setDataContextItems(prev => {
      const keyMap = new Map<string, DataContextItem>();
      for (const item of prev) {
        const key = item.type + '::' + JSON.stringify(item.data);
        keyMap.set(key, item);
      }
      for (const item of newItems) {
        const key = item.type + '::' + JSON.stringify(item.data);
        keyMap.set(key, item);
      }
      const next = Array.from(keyMap.values());
      // 内容未变化时返回原引用，让 React 跳过重渲染
      if (next.length === prev.length && next.every((item, i) => item === prev[i])) {
        return prev;
      }
      return next;
    });
  }, []);

  // 按 type 移除指定类型的所有上下文
  const removeDataContextItemByType = useCallback((type: string) => {
    setDataContextItems(prev => prev.filter(item => item.type !== type));
  }, []);

  // 按索引移除单项
  const removeDataContextItemByIndex = useCallback((index: number) => {
    setDataContextItems(prev => prev.filter((_, i) => i !== index));
  }, []);
  const { agentTools, colAgents, setAgentTools, setAgentTool, setColAgent, setColAgents } = useAgentTools(plugin, plugins, docType, tools);
  const [replies, setReplies] = useState([]);
  const [viewMode, setViewMode] = useState<'linear' | 'tree' | 'trace'>('linear');

  // ─── 树形视图 ───────────────────────────────
  const pluginRef = useRef(plugin);
  pluginRef.current = plugin;
  const getPlugin = useCallback((): { memory: IMessageBody[]; setMemory: (m: IMessageBody[]) => void; conversationId: string; stop: () => void } | null => {
    const p = pluginRef.current;
    if (!p) return null;
    return {
      memory: p.memory,
      setMemory: (m: IMessageBody[]) => { p.memory = m; },
      conversationId: p.conversationId || '',
      stop: () => p.stop(),
    };
  }, []);

  const {
    chatTree,
    initTree,
    initTreeFromMessages,
    onUserSend,
    onAssistantMsg,
    onAssistantMsgUpdate,
    onToolResult,
    onTurnComplete,
    switchBranch: treeSwitchBranch,
    clearTree,
    restoreTree,
    getNodeIdByMsgId,
  } = useChatTree({ resetList, getPlugin });
  const [fileList, setFileList] = useState<File[]>([]);
  const [status, setStatus] = useState<IChatStatus>('done');
  const [placeholder, setPlaceholder] = useState('');
  const [preview, setPreview] = useState<IPreview>(null);
  const [tasks, setTasks] = useState<SiegeTask[]>(getLocalStore('siege-tasks') || []);

  // MCP Integration
  const [mcpGatewayUrl, setMCPGatewayUrl] = useState(MCP_GATEWAY_URL);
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
    mcpRegistryRef.current = new MCPRegistry(mcpGatewayUrl, { proxyBaseUrl: SHEET_CHAT_SITE || undefined, requestTimeout: 300_000 });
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


  const checkAuth = useCallback(async () => {
    if (!user.isAuthenticated) {
      setOpenLogin(true);
      return false;
    }
    return true;

  }, [user?.isAuthenticated]);

  const newChat = () => {
    resetList([]);
    imageStore.clear();
    const newId = uuid();
    clearTree(newId);
    try {
      plugins.forEach((plg) => {
        plg.memory = [];
        plg.conversationId = newId;
        plg.stop();
      });
      plugin.stop();
      setTasks([]);
      setLocalStore('siege-tasks', null);
      setViewMode('linear');
      setTyping(false);
      setStatus('done');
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

  // ─── 动态 ref，供内部闭包使用包装后的版本 ───────────────────────
  const appendMsgRef = useRef<(msg: IChatMessage) => void>(appendMsg);
  const updateMsgRef = useRef<(messageId: string, msg: ChatMessageWithoutId) => void>(updateMsg);

  const sendMsg = useCallback(async (message: IChatMessage) => {
    const currentAppend = appendMsgRef.current;
    const currentUpdate = updateMsgRef.current;
    if (!message.role || message.role === 'user') {
      // role is null or role is user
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

        if (dataContextItems.length > 0) {
          const contextStr = dataContextItems.map(item => {
            const hint = item.hint ? `Hint: ${item.hint}\n` : '';
            const dataStr = typeof item.data === 'string' ? item.data : JSON.stringify(item.data, null, 2);
            return `[Context Type: ${item.type}]\n${hint}${dataStr}`;
          }).join('\n\n---\n\n');
          message.context = contextStr;
          message.contextItems = [...dataContextItems];
          setDataContextItems([]);
        }
        currentAppend(message);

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
            const path = `${file.name}`;
            await fs.writeBinary(path, file);
            uploadedMetas.push({ path, fileName: file.name, fileType: file.type, size: file.size });
          }
          await sleep(100);
          progress(((i + 1) / message.files.length) * 100);
        }

        // Build display content: image markdown + file path/size info, concatenated as user message
        const fileLines = [
          ...imageParts,
          ...uploadedMetas.map(m => `📎 ${m.fileName} (path: ${m.path}, size: ${formatFileSize(m.size)}, source: Project Files)`)
        ];
        message.content = fileLines.join('\n') || '';
        message.text = message.content;
        message.files = [];
        message.type = 'text';
        currentAppend(message);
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
            const path = `${file.name}`;
            await fs.writeBinary(path, file);
            uploadedMetas.push({ path, fileName: file.name, fileType: file.type, size: file.size });
          }
          await sleep(100);
          progress(((i + 1) / message.files.length) * 100);
        }
        const text = message.text || '';
        const fileLines = [
          ...imageParts,
          ...uploadedMetas.map(m => `📎 ${m.fileName} (path: ${m.path}, size: ${formatFileSize(m.size)}, source: Project Files)`)
        ];
        message.content = fileLines.length > 0
          ? `${fileLines.join('\n')}\n\n${text}`.trim()
          : text;
        message.text = message.content;
        message.files = [];
        message.type = 'text';
        currentAppend(message);
      } else {
        currentAppend(message);
      }
    }
    setTimeout(() => {
      publish(message);
    }, 0);

  }, [model, plugins, dataContextItems, user]);


  const subscribeMessage = useCallback(() => {
    if (!plugin) {
      return;
    }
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
      } catch (e: any) {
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
    args.source = args.source || 'chat';
    args.sessionId = args.sessionId || plugin.conversationId || undefined;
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

  // Fetch admin-configured built-in agent overrides (enterprise-only). Falls
  // back to the built-in defaults on any failure / absence of the capability.
  const loadBuiltinOverrides = useCallback(async (): Promise<IChatPlugin[]> => {
    // Non-enterprise backends don't advertise this capability → keep defaults,
    // and skip the extra request entirely (no impact on C-end).
    // try {
    //   const res = await fetch('/api/server-config', { method: 'GET' });
    //   const cfg = await res.json();
    //   if (!cfg || cfg.agentOverridesEnabled !== true) {
    //     return [...insidePlugins];
    //   }
    // } catch (e) {
    //   // network error / no server-config → treat as no override
    //   return [...insidePlugins];
    // }

    try {
      const overrides = (await api.getBuiltinAgentConfigs({ type: docType })) as Partial<IAgent>[];
      if (!Array.isArray(overrides) || overrides.length === 0) {
        return [...insidePlugins];
      }
      return applyBuiltinOverrides([...insidePlugins], overrides);
    } catch (e) {
      console.log('[loadBuiltinOverrides]', e);
      return [...insidePlugins];
    }
  }, [insidePlugins, docType]);

  const loadAgents = async () => {
    try {
      // 1) built-in plugins, possibly overridden by enterprise admin config
      const basePlugins = await loadBuiltinOverrides();
      // 2) user's own custom agents (appended)
      const list = await userApi.getAgents({
        email: user.email,
        type: docType,
      });
      if (list && list.length > 0) {
        const customAgents = list.map((agent: IAgent) => {
          return new CustomAgent(agent);
        });
        setPlugins(basePlugins.concat(customAgents));
      } else {
        setPlugins(basePlugins);
      }
      setPlugin(basePlugins[0])
      setLoading(false);
    } catch (e) {
      console.log(e);
    } finally {
      // Bootstrap finished (overrides + custom agents resolved, or failed):
      // release the loading gate so children render with final plugin data.
      setLoading(false);
    }
  };

  const showMessage = (message: string | React.ReactNode, role: 'tool' | 'assistant' | 'thinking' = 'tool', type: ChatMessageType = 'text', toolMeta?: ToolMessageMeta) => {
    const doAppend = (m: IChatMessage) => appendMsgRef.current(m);
    const doUpdate = (id: string, m: ChatMessageWithoutId) => updateMsgRef.current(id, m);
    if (role === 'thinking') {
      const startTime = Date.now();
      const msg = buildChatMessage(<Thinking status='running' content={`${message}`} startTime={startTime} />, 'card', 'assistant');
      doAppend(msg);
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
      let meta: ToolMessageMeta = {
        status: 'running',
        name: toolMeta?.name ?? String(message ?? 'tool'),
        ...(toolMeta ?? {}),
        text: toolMeta?.text ?? (typeof message === 'string' ? message : ''),
      };
      const build = () => buildChatMessage('', 'tool', 'assistant', undefined, undefined, undefined, { ...meta });
      const msg = build();
      doAppend(msg);
      const apply = (partial: Partial<ToolMessageMeta>) => {
        meta = { ...meta, ...partial };
        doUpdate(msg._id, build());
      };
      return {
        delete() {
          deleteMsg(msg._id);
        },
        update(message: string) {
          apply({ text: message });
        },
        setMeta(partial: Partial<ToolMessageMeta>) {
          apply(partial);
        },
        succeeded(result?: string, durationMs?: number) {
          apply({ status: 'success', ...(result !== undefined ? { result } : {}), ...(durationMs !== undefined ? { durationMs } : {}) });
        },
        failed(error: string) {
          apply({ status: 'failed', result: error });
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
        doAppend(msg);
      }
      return {
        delete() {
          deleteMsg(msg._id);
        },
        update(message: string | React.ReactNode) {
          if (isAppend) {
            const result = buildChatMessage(message, type, 'assistant',);
            result._id = msg._id;
            doUpdate(msg._id, result);
          } else {
            isAppend = true;
            const result = buildChatMessage(message, type, 'assistant',);
            result._id = msg._id;
            doAppend(result);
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
        // 当树存在时，从树的所有节点（包括所有 fork 分支）收集完整的消息和记忆，
        // 否则仅保存当前活跃路径的消息/记忆会导致其他分支的 ID 引用失效。
        let persistedMessages: IChatMessage[];
        let persistedMemory: IMessageBody[];

        const tree = treeRef.current;
        if (tree) {
          const msgMap = new Map<string, IChatMessage>();
          const memMap = new Map<string | number, IMessageBody>();
          for (const node of Object.values(tree.nodes)) {
            for (const m of node.msgRefs) {
              msgMap.set(m._id, m);
            }
            for (const m of node.memoryRefs) {
              if (m.key != null) memMap.set(m.key, m);
            }
          }
          persistedMessages = [...msgMap.values()].filter(msg => msg.type !== 'card');
          persistedMemory = [...memMap.values()];
        } else {
          persistedMessages = messages.filter(msg => msg.type !== 'card');
          persistedMemory = plugin.memory;
        }

        // store session to index db
        const docInfo = await getDocInfo(docType).catch(() => null);
        const session = {
          id: plugin.conversationId,
          model,
          input: messages[0].content,
          messages: persistedMessages,
          memory: persistedMemory,
          // Enterprise sync_session discards images — don't ship base64 payloads.
          images: undefined,
          tasks: getLocalStore('siege-tasks') || [],
          agent: plugin.action,
          createdAt: new Date().toISOString(),
          projectId: currentProject?.id,
          docId: docInfo?.id,
          docName: docInfo?.name,
          tree: tree
            ? serializeTree(tree)
            : undefined,
        }
        saveSession(session);
      }
    } catch (e) {
      console.log(e);
    }
  }

  // ─── 将 treeRef 暴露出来让包装函数能用 ───────────────────────────────
  const treeRef = useRef<IChatTree | null>(null);
  useEffect(() => {
    treeRef.current = chatTree as IChatTree | null;
  }, [chatTree]);

  // ─── 树：包装 sendMsg，拦截用户消息 ───────────────────────────────
  const sendMsgWithTree = useCallback(async (message: IChatMessage) => {
    if (chatTree) {
      if (!plugin?._onMemoryPush) {
        plugin!._onMemoryPush = (memMsg: IMessageBody) => {
          if (memMsg.role === 'tool' || memMsg.role === 'assistant') {
            onToolResult(null, memMsg);
          }
        };
      }
      onUserSend(message, {
        role: 'user',
        content: typeof message.content === 'string' ? message.content : '',
        key: message._id,
      });
    }
    await sendMsg(message);
  }, [chatTree, sendMsg, onUserSend, plugin, onToolResult]);

  // ─── 树：包装 appendMsg ───────────────────────────────
  const appendMsgWithTree = useCallback((msg: IChatMessage) => {
    console.log(msg);
    appendMsg(msg);
    if (!treeRef.current) return;
    if ((msg.role === 'assistant' && (msg.type === 'text' || msg.type === 'email')) || msg.type === 'tool') {
      onAssistantMsg(msg, null);
    }
  }, [appendMsg, onAssistantMsg]);

  // ─── 树：包装 updateMsg ───────────────────────────────
  const updateMsgWithTree = useCallback((messageId: string, msg: ChatMessageWithoutId) => {
    updateMsg(messageId, msg);
    if (chatTree) {
      onAssistantMsgUpdate(messageId, msg as IChatMessage);
    }
  }, [chatTree, updateMsg, onAssistantMsgUpdate]);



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
    appendMsg: appendMsgWithTree,
    resetList,
    setTyping,
    prependMsgs,
    updateMsg: updateMsgWithTree,
    deleteMsg,
    sendMsg: sendMsgWithTree,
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
    dataContextItems,
    setDataContextItems,
    mergeDataContextItems,
    removeDataContextItemByType,
    removeDataContextItemByIndex,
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
    projectsLoading,

    // ─── 树形视图 ───────────────────────────────
    chatTree: chatTree as IChatTree | null | undefined,
    viewMode,
    setViewMode,
    switchBranch: treeSwitchBranch,
    initTree,
    clearTree,
    restoreTree,
    getNodeIdByMsgId,
  };

  // ─── 提前初始化 IndexedDB ──────────────────────────────────────────
  useEffect(() => {
    initDB(docType).catch((e) => {
      console.error('Failed to init DB:', e);
    });
  }, [docType]);

  // ─── 树：初始化，只要有 conversationId 且无树就创建 ───────────────
  useEffect(() => {
    if (!plugin) {
      return;
    }
    if (plugin?.conversationId && !chatTree) {
      if (messages.length > 0) {
        // 有现有消息 → 从消息构建树
        initTreeFromMessages(plugin.conversationId || uuid(), messages, plugin.memory);
      } else {
        // 无消息 → 空树
        initTree(plugin.conversationId || uuid());
      }
    }
  }, [plugin?.conversationId, chatTree, initTree, initTreeFromMessages, messages, plugin?.memory]);

  useEffect(() => {
    if (!plugin) {
      return;
    }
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
  }, [plugin]);

  useEffect(() => {
    if (!plugin) {
      return;
    }
    plugin.context = context.current;
    console.log('plugin.onLoad', plugin.onLoad)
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
    // ChatProvider is only mounted in authenticated state
    // (see components/main/index.enter.tsx AppGate), so bootstrap runs once.
    if (!user.isAuthenticated) {
      return;
    }
    loadAgents();
  }, [user.isAuthenticated]);

  useEffect(() => {
    if (!user.isAuthenticated) {
      return;
    }
    loadProjects?.();
  }, [user?.isAuthenticated]);

  useEffect(() => {
    setLocalStore('siege-tasks', tasks);
  }, [tasks]);

  const prevStatusRef = useRef<IChatStatus>(status);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;

    // Only save when status transitions from non-done to done
    // This prevents restore/messages changes from triggering a save
    if (prev !== 'done' && status === 'done') {
      if (messages.length > 0) {
        saveChatHistory();
      }
    }
  }, [status]);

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

  return (
    <ChatContext.Provider value={context.current}>
      {children}
    </ChatContext.Provider>
  );
};

export { ChatContext, ChatProvider };