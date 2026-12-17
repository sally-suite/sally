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
import { IChatTree } from 'chat-list/types/tree';
import { serializeTree } from 'chat-list/utils/tree';
import { dataContextItemMergeKey } from 'chat-list/utils/data-context-merge';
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
import { platform, sleep, uuid } from 'chat-list/utils';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { parseImage, formatFileSize } from 'chat-list/utils/file';
import { getProjectFileService } from 'chat-list/service/file';
import useModel from 'chat-list/hook/useModel';
import useProject from 'chat-list/hook/useProject';
import toolMap from 'chat-list/tools';
import useAgentTools from 'chat-list/hook/useAgentTools';
import { useChatOutboundPipeline } from 'chat-list/hook/useChatOutboundPipeline';
import { isUserChatMessage } from 'chat-list/utils/user-message';
import userApi from '@api/user';
import api from '@api/index';
import CustomAgent from 'chat-list/plugins/custom';
import { applyBuiltinOverrides } from 'chat-list/plugins/override';
import { cacheAgentMentionLabel } from 'chat-list/utils/agent-mention';
import { IAgent } from 'chat-list/types/agent';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import usePrompts from 'chat-list/hook/usePrompts';
import imageStore from 'chat-list/utils/image';
import { initDB, saveSession } from 'chat-list/service/session';
import NewChatConfirm from 'chat-list/components/new-chat-confirm';
import { cancelAgentLoopRun, getAgentLoopStatus } from 'chat-list/service/agent-loop';
import { getAgentRunState, isSessionRunning, removeAgentRunState, updateAgentRunState } from 'chat-list/store/agent-run-state';
import { getDocInfo } from 'chat-list/service/doc-info';
import { createThinkingMessageHandle } from 'chat-list/utils/structured-message';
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

  const mergeDataContextItems = useCallback((newItems: DataContextItem[]) => {
    setDataContextItems(prev => {
      const keyMap = new Map<string, DataContextItem>();
      for (const item of prev) {
        keyMap.set(dataContextItemMergeKey(item), item);
      }
      for (const item of newItems) {
        keyMap.set(dataContextItemMergeKey(item), item);
      }
      const next = Array.from(keyMap.values());
      // Keep same reference when unchanged so React can skip re-renders
      if (next.length === prev.length && next.every((item, i) => item === prev[i])) {
        return prev;
      }
      return next;
    });
  }, []);

  const removeDataContextItemByType = useCallback((type: string) => {
    setDataContextItems(prev => prev.filter(item => item.type !== type));
  }, []);
  const removeDataContextItemByIndex = useCallback((index: number) => {
    setDataContextItems(prev => prev.filter((_, i) => i !== index));
  }, []);
  const removeDataContextItemsBySourceInstanceId = useCallback((sourceInstanceId: string) => {
    setDataContextItems((prev) => prev.filter((item) => item.sourceInstanceId !== sourceInstanceId));
  }, []);
  const { agentTools, colAgents, setAgentTools, setAgentTool, setColAgent, setColAgents } = useAgentTools(plugin, plugins, docType, tools);
  const [replies, setReplies] = useState([]);
  const [viewMode, setViewMode] = useState<'linear' | 'tree' | 'trace'>('linear');

  // ─── Tree view ───────────────────────────────
  const pluginRef = useRef(plugin);
  pluginRef.current = plugin;
  const pluginsRef = useRef(plugins);
  pluginsRef.current = plugins;
  const commitUserMessageRef = useRef<(message: IChatMessage) => void | Promise<void>>(async () => { });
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
    forkBranch: treeForkBranch,
    clearTree,
    restoreTree,
    getNodeIdByMsgId,
  } = useChatTree({ resetList, getPlugin });
  const [fileList, setFileList] = useState<File[]>([]);
  const [status, setStatus] = useState<IChatStatus>('done');
  const {
    outboundQueue,
    dispatchOutboundMessage,
    executeOutboundMessage,
    removeOutboundMessage,
    resumeOutboundQueue,
    outboundDispatchPaused,
    clearOutboundQueue,
    stopAgent,
    bindSendMsg,
  } = useChatOutboundPipeline({
    status,
    typing,
    mute,
    setMute,
    setTyping,
    setStatus,
    appendMsg,
    setUserState,
    getPlugin: () => pluginRef.current,
    getPlugins: () => pluginsRef.current,
    commitUserMessageRef,
  });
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

  const addUserMCPServer = useCallback(async (config: {
    name: string;
    description?: string;
    tag?: string;
    locale?: string | null;
    url: string;
    authRequired?: boolean;
    authWebsite?: string;
    authHeaders?: Record<string, string>;
  }) => {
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

  // Conversations whose chat history is (or was) written by the server-side
  // agent loop: the server is the single writer for these (design doc §5.1),
  // so saveChatHistory must skip them — a client full sync would replace rows
  // the server wrote while no client was attached.
  const serverRunSessionsRef = useRef<Set<string>>(new Set());
  const markServerAgentRun = useCallback((sessionId: string) => {
    if (!sessionId) return;
    serverRunSessionsRef.current.add(sessionId);
    // The server's run.start bootstrap creates/updates the session row; nudge
    // the session list once the row is likely there so a brand-new
    // conversation appears in the sidebar while the run is still executing.
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('chat_history_changed', {
          detail: { id: sessionId, existing: true },
        }));
      }, 1500);
    }
  }, []);

  const [newChatPromptOpen, setNewChatPromptOpen] = useState(false);

  const doNewChat = (mode: 'terminate' | 'background') => {
    // 'terminate': cancel the server-side run of the conversation being left —
    // everything produced up to the cancel point is persisted incrementally.
    // 'background': leave the run alive; the server keeps executing and
    // persisting, and the client re-attaches (/status + /events) when the user
    // returns to the conversation.
    const prevSessionId = plugin?.conversationId;
    if (mode === 'terminate' && prevSessionId) {
      cancelAgentLoopRun(prevSessionId).catch(() => {});
    }
    resetList([]);
    imageStore.clear();
    const newId = uuid();
    clearTree(newId);
    try {
      const keepServerRun = mode === 'background';
      plugins.forEach((plg) => {
        plg.memory = [];
        plg.conversationId = newId;
        if (keepServerRun) {
          // Background: the abandoned SSE subscription keeps receiving events
          // for the old conversation; its isStaleRun guard drops them while
          // the user is away, and re-renders them when the user returns.
          (plg as any).stopped = false;
        } else {
          plg.stop();
        }
      });
      if (keepServerRun) {
        (plugin as any).stopped = false;
      } else {
        plugin.stop();
        // terminate：原会话的 run 已被 stop 取消，清掉其运行状态条目
        // （会话列表「运行中」标记立即消失）；background 保留条目继续监控。
        if (prevSessionId) {
          removeAgentRunState(prevSessionId);
        }
      }
      setTasks([]);
      setLocalStore('siege-tasks', null);
      setViewMode('linear');
      setTyping(false);
      setStatus('done');
      clearOutboundQueue();
    } catch (e) {
      console.log(e);
    }
  };

  const newChat = () => {
    // Three-way confirm (design doc §5.2) only when something is actually
    // running; an idle conversation can switch unconditionally.
    // 并行 run：只看「当前会话」是否有 live run（per-session Map），
    // 其他会话后台运行不影响这里。
    const running = status !== 'done' || isSessionRunning(plugin?.conversationId);
    if (running) {
      setNewChatPromptOpen(true);
      return;
    }
    doNewChat('terminate');
  };

  const decideNewChat = (mode: 'terminate' | 'background' | 'cancel') => {
    setNewChatPromptOpen(false);
    if (mode === 'cancel') return;
    doNewChat(mode);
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

  // Refs for tree-aware append/update wrappers used inside closures
  const appendMsgRef = useRef<(msg: IChatMessage) => void>(appendMsg);
  const updateMsgRef = useRef<(messageId: string, msg: ChatMessageWithoutId) => void>(updateMsg);

  const sendMsg = useCallback(async (message: IChatMessage) => {
    if (isUserChatMessage(message)) {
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
      }
    }
    if (isUserChatMessage(message)) {
      await dispatchOutboundMessage(message);
    }
  }, [model, plugins, dataContextItems, user, dispatchOutboundMessage]);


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
      const merged = applyBuiltinOverrides([...insidePlugins], overrides);
      // Persist the overridden @handle so the document workspace chat gate /
      // roster can display it synchronously on first paint.
      const primary = merged[0];
      const handle = (primary?.name || '').trim().replace(/\s+/g, '');
      if (handle) cacheAgentMentionLabel(`@${handle}`);
      return merged;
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

  const showMessage = (message: string | React.ReactNode, role: 'tool' | 'assistant' | 'thinking' = 'tool', type: ChatMessageType = 'text', toolMeta?: ToolMessageMeta, msgId?: string) => {
    const doAppend = (m: IChatMessage) => appendMsgRef.current(m);
    const doUpdate = (id: string, m: ChatMessageWithoutId) => updateMsgRef.current(id, m);
    if (role === 'thinking') {
      return createThinkingMessageHandle(`${message}`, doAppend, doUpdate, deleteMsg);
    } else if (role === 'tool') {
      let meta: ToolMessageMeta = {
        status: 'running',
        name: toolMeta?.name ?? String(message ?? 'tool'),
        ...(toolMeta ?? {}),
        text: toolMeta?.text ?? (typeof message === 'string' ? message : ''),
      };
      const build = () => buildChatMessage('', 'tool', 'assistant', undefined, undefined, undefined, { ...meta });
      const msg = build();
      // Adopt the server's id when the bubble comes from the agent-loop stream.
      if (msgId) msg._id = msgId;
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

  const setAgentMode = useCallback((agent: string, modeType: ModeType) => {
    setMode({
      ...mode,
      [agent]: modeType,
    });
  }, [mode, setMode]);

  const saveChatHistory = async () => {
    try {
      // Single-writer guard: authenticated server agent-loop builds persist
      // chat history server-side (SessionPersister); the client must not also
      // save, or its full sync could delete rows written while detached.
      if (user.isAuthenticated && plugin && serverRunSessionsRef.current.has(plugin.conversationId)) {
        // The server wrote this session; still notify the session list/nav so
        // the new conversation shows up as soon as the turn completes.
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('chat_history_changed', {
            detail: { id: plugin.conversationId, existing: true },
          }));
        }
        return;
      }
      await initDB(docType)
      if (messages.length > 0) {
        // When a tree exists, persist messages/memory from all nodes (including fork branches);
        // saving only the active path would break id references on other branches.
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

  // Keep treeRef in sync for wrapper functions
  const treeRef = useRef<IChatTree | null>(null);
  useEffect(() => {
    treeRef.current = chatTree as IChatTree | null;
  }, [chatTree]);

  // ─── Re-attach to a live server run ──────────────────────────────────
  // Runs survive a client detach: the server keeps persisting whether or not a
  // browser is attached. Opening a conversation with a live run must therefore
  // resubscribe (GET /agent-loop/events) instead of rendering a dead chat.
  //
  // 并行 run：全局 status/typing 是「当前会话」运行状态的视图。切换会话时
  // 先按 per-session 状态 Map（store/agent-run-state）同步视图——本地有实时
  // 状态的会话直接应用、无需 attach；没有的再探测服务端兜底。
  useEffect(() => {
    const sessionId = plugin?.conversationId;
    if (!sessionId) return;
    // 先清掉上一会话残留的 typing 气泡与 ref。
    setTyping(false);
    const runState = getAgentRunState(sessionId);
    if (runState?.running) {
      setStatus(runState.status === 'done' ? 'typing' : runState.status);
      if (runState.typing) setTyping(true);
      if (runState.attached) return;
      // running 但 attached=false（后台续连耗尽 / 流死亡）：本实例没有
      // 活跃流在喂数据，视图只是暂显，走下方探测重连。
    } else {
      setStatus('done');
    }
    if (!plugin?.resumeServerRun) return;
    let cancelled = false;
    (async () => {
      const status = await getAgentLoopStatus(sessionId);
      if (cancelled) return;
      if (status.running !== true) {
        // Map 残留失真（断网期间 run 已结束等）：按服务端实况校正视图
        if (getAgentRunState(sessionId)?.running) {
          updateAgentRunState(sessionId, { running: false, attached: false, status: 'done', activity: null, typing: false });
          setStatus('done');
        }
        return;
      }
      await plugin.resumeServerRun?.();
    })();
    return () => {
      cancelled = true;
    };
  }, [plugin?.conversationId, plugin?.action]);

  // Tree-aware appendMsg
  const appendMsgWithTree = useCallback((msg: IChatMessage) => {
    appendMsg(msg);
    if (!treeRef.current) return;
    if ((msg.role === 'assistant' && (msg.type === 'text' || msg.type === 'email')) || msg.type === 'tool') {
      onAssistantMsg(msg, null);
    }
  }, [appendMsg, onAssistantMsg]);

  // Tree-aware updateMsg
  const updateMsgWithTree = useCallback((messageId: string, msg: ChatMessageWithoutId) => {
    updateMsg(messageId, msg);
    if (chatTree) {
      onAssistantMsgUpdate(messageId, msg as IChatMessage);
    }
  }, [chatTree, updateMsg, onAssistantMsgUpdate]);


  appendMsgRef.current = appendMsgWithTree;
  updateMsgRef.current = updateMsgWithTree;

  useEffect(() => {
    commitUserMessageRef.current = async (message: IChatMessage) => {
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
      appendMsgWithTree(message);
    };
  }, [chatTree, plugin, onUserSend, onToolResult, appendMsgWithTree]);

  useEffect(() => {
    bindSendMsg(sendMsg);
  }, [bindSendMsg, sendMsg]);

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
    dataContextItems,
    setDataContextItems,
    mergeDataContextItems,
    removeDataContextItemByType,
    removeDataContextItemByIndex,
    removeDataContextItemsBySourceInstanceId,
    tools,
    agentTools,
    colAgents,
    setAgentTools,
    setAgentTool,
    setColAgent,
    setColAgents,
    newChat,
    markServerAgentRun,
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
    loadProjects,

    // ─── Tree view ───────────────────────────────
    chatTree: chatTree as IChatTree | null | undefined,
    viewMode,
    setViewMode,
    switchBranch: treeSwitchBranch,
    forkBranch: treeForkBranch,
    initTree,
    clearTree,
    restoreTree,
    getNodeIdByMsgId,

    outboundQueue,
    executeOutboundMessage,
    removeOutboundMessage,
    resumeOutboundQueue,
    outboundDispatchPaused,
    stopAgent,
  };

  // Eager IndexedDB init
  useEffect(() => {
    initDB(docType).catch((e) => {
      console.error('Failed to init DB:', e);
    });
  }, [docType]);

  // Create tree when conversationId is set and no tree yet
  useEffect(() => {
    if (!plugin) {
      return;
    }
    if (plugin?.conversationId && !chatTree) {
      if (messages.length > 0) {
        initTreeFromMessages(plugin.conversationId || uuid(), messages, plugin.memory);
      } else {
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
  const prevConversationIdRef = useRef<string | undefined>(plugin?.conversationId);
  // 当前全局 status 所属的会话：用于把「非 done → done」的保存归属到正确的会话。
  const statusConversationIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const conversationId = plugin?.conversationId;
    const prevConversationId = prevConversationIdRef.current;
    prevConversationIdRef.current = conversationId;
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;

    // 会话切换时（restoreSession 先改写 conversationId，再异步恢复目标会话的
    // messages/tree），此刻的 status 仍是旧会话的残留，不参与保存判断。否则
    // 切换副作用把 status 置为 done 时，会把旧会话（可能仍在运行）的消息按
    // 新会话 id 写库，表现为把执行中的会话复制到了刚切换的会话上。
    if (prevConversationId !== conversationId) return;

    if (status !== 'done') {
      statusConversationIdRef.current = conversationId;
      return;
    }
    if (prev !== 'done') {
      // 仅当结束的 run 属于当前会话时才保存
      if (statusConversationIdRef.current === conversationId && messages.length > 0) {
        saveChatHistory();
      }
      statusConversationIdRef.current = undefined;
    }
  }, [status, plugin?.conversationId]);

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
      <NewChatConfirm open={newChatPromptOpen} onDecide={decideNewChat} />
    </ChatContext.Provider>
  );
};

export { ChatContext, ChatProvider };