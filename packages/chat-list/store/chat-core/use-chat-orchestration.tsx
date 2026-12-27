import {
  ChatState,
  IChatPlugin,
} from 'chat-list/types/plugin';
import { ChatMessageType, ChatMessageWithoutId, IChatMessage, ToolMessageMeta } from 'chat-list/types/message';
import { useChatTree } from 'chat-list/hook/useChatTree';
import { IChatTree } from 'chat-list/types/tree';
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
import { sleep, uuid } from 'chat-list/utils';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { parseImage, formatFileSize } from 'chat-list/utils/file';
import { getProjectFileService } from 'chat-list/service/file';
import useModel from 'chat-list/hook/useModel';
import useProject from 'chat-list/hook/useProject';
import {
  bindChatActions,
  useAgentState,
  useChatProviderReset,
  useComposerState,
  useProjectState,
  useSessionMessages,
  useSessionView,
} from 'chat-list/store/chat-adapter';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import toolMap from 'chat-list/tools';
import useAgentTools from 'chat-list/hook/useAgentTools';
import { useChatOutboundPipeline } from 'chat-list/hook/useChatOutboundPipeline';
import { isUserChatMessage } from 'chat-list/utils/user-message';
import userApi from '@api/user';
import CustomAgent from 'chat-list/plugins/custom';
import { IAgent } from 'chat-list/types/agent';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import usePrompts from 'chat-list/hook/usePrompts';
import imageStore from 'chat-list/utils/image';
import { initDB, saveSession } from 'chat-list/service/session';
import NewChatConfirm from 'chat-list/components/new-chat-confirm';
import { cancelAgentLoopRun, getAgentLoopStatus } from 'chat-list/service/agent-loop';
import { getAgentRunState, isSessionRunning, removeAgentRunState, updateAgentRunState } from 'chat-list/store/agent-run-state';
import {
  isServerRunSession,
  markServerRunSession,
  selectRunActivity,
  setActiveRunActivity,
  setActiveRunStatus,
  setActiveRunTyping,
  subscribeRunEnd,
  useActiveRunStatus,
  useRunStore,
} from 'chat-list/store/chat-core/run-store';
import { getDocInfo } from 'chat-list/service/doc-info';
import { createThinkingMessageHandle } from 'chat-list/utils/structured-message';
import { MCPRegistry } from 'chat-list/mcp';
import { MCP_GATEWAY_URL } from 'chat-list/config/site';
import type { ChatCoreConfig } from './types';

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
  dataContextItems: [],
  tools: [],
  preview: null,
  currentProject: null,
  projects: [],
});

export interface ChatCoreProviderProps {
  config: ChatCoreConfig;
  /** 平台装配文件传入的 built-in plugins（enter 下初始为空，由 loadAgents 填充） */
  plugins: IChatPlugin[];
  children: React.ReactNode;
}

/**
 * 平台无关的聊天编排核心：把原 desk / enter 两份 ChatProvider 的共享逻辑收在一处，
 * 平台差异全部通过 config 注入（见 ./types.ts）。
 */
const ChatCoreProvider = ({ config, plugins: insidePlugins, children }: ChatCoreProviderProps) => {
  const configRef = useRef(config);
  configRef.current = config;
  const { docType } = config;
  const PLATFORM = config.platform;
  useChatProviderReset(config.initialPlugins(insidePlugins));
  const { user, setUserState, updatePoints, setOpenLogin } = useContext(UserContext);
  const tools = toolMap[docType];
  const { plugins, setPlugins, plugin, setPlugin, replies, setReplies, loading, setLoading } = useAgentState();

  const {
    typing,
    messages,
    appendMsg,
    // 仅控制 typing 气泡的原始 action；context.setTyping 在此基础上同步 run-store（见下）
    setTyping: setTypingBubble,
    prependMsgs,
    updateMsg,
    resetList,
    deleteMsg
  } = useSessionMessages();
  const context = useRef<ChatState>(null);
  const {
    text,
    setText,
    placeholder,
    setPlaceholder,
    fileList,
    setFileList,
    preview,
    setPreview,
    dataContextItems,
    setDataContextItems,
    mergeDataContextItems,
    removeDataContextItemByType,
    removeDataContextItemByIndex,
    removeDataContextItemsBySourceInstanceId,
    dataAsContext,
    setDataAsContext,
    mode,
    setAgentMode,
    mute,
    setMute,
  } = useComposerState();
  const { model, setModel, provider, setProvider, setApiKey, setBaseUrl, getApiKey, getBaseUrl, enableThinking, setEnableThinking } = useModel();
  const { currentProject, setCurrentProject, projects, setProjects, loading: projectsLoading, loadProjects } = useProject();
  const { tasks, setTasks } = useProjectState();
  const { prompts, loadPrompts } = usePrompts(docType);
  const { agentTools, colAgents, setAgentTools, setAgentTool, setColAgent, setColAgents } = useAgentTools(plugin, plugins, docType, tools);
  const { viewMode, setViewMode } = useSessionView();
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const setActiveSessionId = useSessionStore((s) => s.setActiveSessionId);
  // 当前会话 id 一等化到 session-store：跟随当前插件的会话 id（切换 agent 时同步；
  // plugin 为 null（enter 加载 agents 前）时跳过，保留占位状态）
  useEffect(() => {
    if (plugin) setActiveSessionId(plugin.conversationId || null);
  }, [plugin?.action, plugin?.conversationId]);

  // ─── Tree view ───────────────────────────────
  const pluginRef = useRef(plugin);
  pluginRef.current = plugin;
  const pluginsRef = useRef(plugins);
  pluginsRef.current = plugins;
  const commitUserMessageRef = useRef<(message: IChatMessage) => void | Promise<void>>(async () => { });
  const saveChatHistoryRef = useRef<(() => void) | null>(null);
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
  // status / agentActivity 由 run-store 按当前会话派生（设计文档 §5.1），切换会话自动获得正确投影
  const { status } = useActiveRunStatus();
  const agentActivity = useRunStore((s) => selectRunActivity(s, activeSessionId));
  // context.setStatus / setAgentActivity：写入当前会话条目，插件调用语义不变
  const setStatus = setActiveRunStatus;
  const setAgentActivity = setActiveRunActivity;
  // context.setTyping：控制 typing 气泡（session-store）并同步当前会话的 run 状态
  const setTyping = useCallback((typing: boolean) => {
    setTypingBubble(typing);
    setActiveRunTyping(typing);
  }, [setTypingBubble]);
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
    setAgentActivity,
    appendMsg,
    setUserState,
    getPlugin: () => pluginRef.current,
    getPlugins: () => pluginsRef.current,
    commitUserMessageRef,
  });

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
    mcpRegistryRef.current = new MCPRegistry(mcpGatewayUrl, { proxyBaseUrl: configRef.current.mcpProxyBaseUrl(), requestTimeout: 300_000 });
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

  // 隐私检查由平台装配注入（desk/office 检查 SHOW_PRIVATE_STATE 并插入隐私卡；enter 不提供）
  const checkPrivacyState = useCallback(async () => {
    const checkPrivacy = configRef.current.checkPrivacy;
    if (!checkPrivacy) {
      return true;
    }
    return checkPrivacy({
      newChat: () => newChat(),
      appendMsg: (msg: IChatMessage) => appendMsg(msg),
    });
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

  /** Stop streaming/task for the current session without clearing messages or memory. */
  const stopChat = useCallback(() => {
    stopAgent();
  }, [stopAgent]);

  /**
   * Switch agent: stop the previous agent's run first (avoid cross-talk, typing/status races,
   * wrong agent field on LLM requests), then reset messages and tree. Each agent has its own
   * memory and conversationId. Exposed as context.setPlugin for UI callers.
   */
  const switchPlugin = useCallback((plg: IChatPlugin) => {
    const prev = pluginRef.current;
    if (prev && prev !== plg) {
      // Stop old agent before changing plugin so cancel uses the correct session id
      stopChat();
      // Per-agent session: clear messages and rebuild tree for the new agent
      resetList([]);
      clearTree(plg?.conversationId || uuid());
      setViewMode('linear');
    }
    setPlugin(plg);
  }, [stopChat, resetList, clearTree]);

  // Conversations whose chat history is (or was) written by the server-side
  // agent loop: the server is the single writer for these (design doc §5.1),
  // so saveChatHistory must skip them — a client full sync would replace rows
  // the server wrote while no client was attached. 标记已迁入 run-store。
  const markServerAgentRun = useCallback((sessionId: string) => {
    if (!sessionId) return;
    markServerRunSession(sessionId);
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

  // 统一后的新会话逻辑（采用原 enter 版的 stop 语义：terminate 停掉所有 plugin 的本地 run；
  // background 保留流，由 isStaleRun 守卫丢弃非当前会话事件）：
  // 'terminate' 同时取消被离开会话的服务端 run（onTerminateRun）；'background' 保留服务端 run。
  const doNewChat = (mode: 'terminate' | 'background') => {
    const prevSessionId = plugin?.conversationId;
    if (mode === 'terminate' && prevSessionId) {
      const onTerminateRun = configRef.current.onTerminateRun;
      if (onTerminateRun) {
        onTerminateRun(prevSessionId);
      } else {
        cancelAgentLoopRun(prevSessionId).catch(() => {});
      }
    }
    resetList([]);
    imageStore.clear();
    const newId = uuid();
    // 先同步切换当前会话 id：后续 setTyping / removeAgentRunState 都作用在新会话上，
    // 不会误写/误清旧会话的运行状态
    setActiveSessionId(newId);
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
      // status / agentActivity 由 run-store 派生：新会话无条目即为 done / null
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
    const running = status !== 'done' || isSessionRunning(pluginRef.current?.conversationId ?? plugin?.conversationId);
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
      if (configRef.current.quickReplyAbort === 'mute') {
        // enter：abort 即切换「继续聊 / 停止」的静音状态
        setMute(!mute);
        setTyping(false);
        appendMsg({
          role: 'user',
          content: mute ? 'Okay, you guys keep talking.' : 'Okay, you guys, stop talking!',
          type: 'text',
          position: 'right'
        });
        return;
      }
      stopChat();
      return;
    }
    if (plugin) {
      plugin.onQuickReply(item);
    }
  }, [plugin, stopChat, mute, setMute, setTyping, appendMsg]);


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

      // Attach structured data context to every outgoing user message
      // (text, file and parts alike) before dispatching.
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
    if (configRef.current.chatSource) {
      args.source = args.source || configRef.current.chatSource;
    }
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

  const loadAgents = async () => {
    const { resolveBasePlugins, selectFirstAgentOnLoad } = configRef.current;
    try {
      // 1) built-in plugins（enter 走 admin overrides；desk 直接用 insidePlugins）
      const basePlugins = resolveBasePlugins
        ? await resolveBasePlugins(insidePlugins, docType)
        : [...insidePlugins];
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
      if (selectFirstAgentOnLoad) {
        // 原始 store setter（不走 switchPlugin）：重载 agent 列表不应重置会话
        setPlugin(basePlugins[0]);
        setLoading(false);
      }
    } catch (e) {
      console.log(e);
    } finally {
      // Bootstrap finished (overrides + custom agents resolved, or failed):
      // release the loading gate so children render with final plugin data.
      if (selectFirstAgentOnLoad) {
        setLoading(false);
      }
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
        // buildChatMessage stamps a fresh uuid on every call; pin the target id
        // or session-store.updateMsg (makeMsg prefers payload _id) would swap
        // the entry's _id on the first write and every later write would
        // silently no-op — delegate cards (multi-write: progress folds then
        // tool.result) froze at "0/N running" because of exactly this.
        doUpdate(msg._id, { ...build(), _id: msg._id });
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

  const saveChatHistory = async () => {
    try {
      // Single-writer guard: authenticated server agent-loop builds persist
      // chat history server-side (SessionPersister); the client must not also
      // save, or its full sync could delete rows written while detached.
      // Legacy local builds (no auth) keep the client-side IndexedDB path.
      if (user.isAuthenticated && plugin && isServerRunSession(plugin.conversationId)) {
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
          images: configRef.current.persistImages ? imageStore.values() : undefined,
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
  // Runs survive a client detach: the server keeps writing to the DB whether
  // or not a browser is attached. Opening a conversation whose run is still
  // alive must therefore resubscribe (GET /agent-loop/events) instead of
  // rendering a dead chat. newChat cancels first, so a run the user just left
  // is never resurrected here.
  //
  // 并行 run：status / agentActivity 已由 run-store 按当前会话派生，切换会话自动
  // 得到正确投影，无需手工同步；这里只负责 typing 气泡的复位/恢复，以及探测服务端
  // 兜底（页面刷新后 Map 为空、或后台 run 刚结束的场景）。
  useEffect(() => {
    const sessionId = plugin?.conversationId;
    if (!sessionId) return;
    // 先清掉上一会话残留的 typing 气泡：restore 路径不会复位它，
    // 不清会让下一会话的 typing 气泡因 ref 已置位而永远不出现。
    // 注意用原始气泡 action（不经 run-store），否则会先改写 runState.typing。
    setTypingBubble(false);
    const runState = getAgentRunState(sessionId);
    if (runState?.running) {
      if (runState.typing) setTypingBubble(true);
      if (runState.attached) return;
      // running 但 attached=false（后台续连耗尽 / 流死亡）：本实例没有
      // 活跃流在喂数据，视图只是暂显，走下方探测重连。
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

  // Re-point the raw-function refs to the tree-aware wrappers AFTER they are
  // defined. showMessage (tool cards, thinking cards) and sendMsg go through
  // these refs; without this, tool messages appended via showMessage bypassed
  // onAssistantMsg and never landed in tree.nodes — so saveChatHistory, which
  // collects from tree nodes, silently dropped them on persist.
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
    setPlugin: switchPlugin,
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
    stopChat,
    status,
    setStatus,
    agentActivity,
    setAgentActivity,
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

    markServerAgentRun,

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
  // 高频组件经 chatActions 代理读取动作，不订阅整个 context
  bindChatActions(context.current);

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
    if (!user.isAuthenticated) {
      return;
    }
    loadAgents();
  }, [user.isAuthenticated]);

  useEffect(() => {
    if (!configRef.current.loadProjectsOnAuth) return;
    if (!user.isAuthenticated) {
      return;
    }
    loadProjects?.();
  }, [user?.isAuthenticated]);

  useEffect(() => {
    // enter 未注入 checkPrivacy：不跑隐私检查，也不提前释放 loading（由 loadAgents 释放）
    if (!configRef.current.checkPrivacy) return;
    if (memStore.privateState) {
      return;
    }
    memStore.privateState = true;
    checkState();
  }, [plugin]);

  // 自动保存：订阅 run-store，按会话 id 判断 run 结束（非 done → done），
  // 仅当结束的是「当前会话」时才保存（替代原 prevStatusRef / prevConversationIdRef /
  // statusConversationIdRef 手工追踪，设计文档 §5.1-4）。saveChatHistory 每次渲染更新到
  // ref，保证订阅回调里拿到最新的 messages / tree / plugin。
  saveChatHistoryRef.current = saveChatHistory;
  useEffect(() => {
    return subscribeRunEnd((sessionId) => {
      // 结束的必须是当前会话：activeSessionId 与 plugin.conversationId 都指向它，
      // 否则（切会话瞬间旧 run 结束）会把消息写到新会话 id 上
      if (sessionId !== useSessionStore.getState().activeSessionId) return;
      if (sessionId !== pluginRef.current?.conversationId) return;
      saveChatHistoryRef.current?.();
    });
  }, []);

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

export { ChatContext, ChatCoreProvider };