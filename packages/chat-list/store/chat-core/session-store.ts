/**
 * session-store —— 会话消息、树视图与当前会话 id。
 *
 * 高频切片（流式逐 token 更新 messages）。非序列化的同步去重守卫与 typing 状态
 * 放模块级变量；store 只存可序列化的状态与 actions。
 * memoryBySession 与 projectRefBySession 分别在阶段 4 / 阶段 3 引入（需先移除
 * plugin 对象上的 memory / conversationId mutation 与按项目引用路由）。
 */
import { create } from 'zustand';
import { uuid } from 'chat-list/utils/common';
import type { IChatMessage, IChatMessages, ChatMessageWithoutId } from 'chat-list/types/message';
import type { IChatTree } from 'chat-list/types/tree';
import type { SessionProjectRef } from './types';

const TIME_GAP = 5 * 60 * 1000;
let lastTs = 0;
const TYPING_ID = '_TYPING_';

const makeMsg = (msg: ChatMessageWithoutId, id?: string): IChatMessage => {
  const ts = msg.createdAt || Date.now();
  const hasTime = msg.hasTime || ts - lastTs > TIME_GAP;
  if (hasTime) {
    lastTs = ts;
  }
  return {
    ...msg,
    _id: msg._id || id || uuid(),
    createdAt: ts,
    position: msg.position || 'left',
    hasTime,
  };
};

/** Ids currently in the list — synchronous dedupe guard for appendMsg（同一 tick 内连续 append 同一 _id 不重复追加） */
const liveIds = new Set<string>();
/** 当前是否显示 typing 气泡（与 state.typing 同步，action 内同步读写） */
let isTyping = false;

export type ViewMode = 'linear' | 'tree' | 'trace';

export interface SessionState {
  /** 当前会话 id（一等字段；与 plugin.conversationId 同步，阶段 4 成为唯一真相源） */
  activeSessionId: string | null;
  messages: IChatMessages;
  /** 是否正在显示 typing 气泡 */
  typing: boolean;
  chatTree: IChatTree | null;
  viewMode: ViewMode;
  /**
   * 会话 → 所属项目的可序列化引用（设计文档 §5.5）：请求时据此路由后端/中继目标，
   * 不持有 BackendScope。内存态，刷新后由 sessionStorage 按会话 id 惰性恢复。
   */
  projectRefBySession: Record<string, SessionProjectRef>;
  setActiveSessionId: (sessionId: string | null) => void;
  appendMsg: (msg: ChatMessageWithoutId) => void;
  prependMsgs: (msgs: IChatMessages) => void;
  updateMsg: (id: string, msg: ChatMessageWithoutId) => void;
  deleteMsg: (id: string) => void;
  resetList: (list?: IChatMessages) => void;
  setTyping: (typing: boolean) => void;
  setChatTree: (tree: IChatTree | null) => void;
  setViewMode: (mode: ViewMode) => void;
}

export const useSessionStore = create<SessionState>()((set, get) => ({
  activeSessionId: null,
  messages: [],
  typing: false,
  chatTree: null,
  viewMode: 'linear',
  projectRefBySession: {},

  setActiveSessionId: (activeSessionId) => set({ activeSessionId }),

  appendMsg: (msg) => {
    const newMsg = makeMsg(msg);
    // Idempotent by `_id`: replaying a live agent-loop stream (re-attach)
    // re-emits bubbles the client already rendered — update in place rather
    // than duplicating them. Server-assigned ids (`msg-*`, `tool-*`, `ui-*`)
    // are stable, so this is safe for every event type.
    //
    // liveIds 同步更新，保证同一 tick 内连续事件不会在 render 提交前重复追加。
    const id = String(newMsg._id ?? '');
    const dedupable = id !== '' && !id.startsWith('_');
    if (dedupable && liveIds.has(id)) {
      isTyping = false;
      set((state) => ({
        typing: false,
        messages: state.messages.map((t) => (t._id === id ? newMsg : t)),
      }));
      return;
    }
    if (dedupable) liveIds.add(id);
    if (isTyping) {
      // 新消息替换掉 typing 气泡（沿用原 useMessages 的行为：_id 取新消息自己的 id）
      isTyping = false;
      set((state) => ({
        typing: false,
        messages: state.messages.map((t) => (t._id === TYPING_ID ? newMsg : t)),
      }));
      return;
    }
    set((state) => ({ messages: [...state.messages, newMsg] }));
  },

  prependMsgs: (msgs) => {
    for (const m of msgs) liveIds.add(String(m._id));
    set((state) => ({ messages: [...msgs, ...state.messages] }));
  },

  updateMsg: (id, msg) => {
    set((state) => ({ messages: state.messages.map((t) => (t._id === id ? makeMsg(msg, id) : t)) }));
  },

  deleteMsg: (id) => {
    liveIds.delete(String(id));
    set((state) => ({ messages: state.messages.filter((t) => t._id !== id) }));
  },

  resetList: (list = []) => {
    liveIds.clear();
    for (const m of list) liveIds.add(String(m._id));
    set({ messages: list });
  },

  setTyping: (typing) => {
    if (typing) {
      if (!isTyping) {
        get().appendMsg({ _id: TYPING_ID, type: 'typing' });
        isTyping = true;
        set({ typing: true });
      }
      return;
    }
    if (isTyping) {
      get().deleteMsg(TYPING_ID);
      isTyping = false;
      set({ typing: false });
    }
  },

  setChatTree: (chatTree) => set({ chatTree }),
  setViewMode: (viewMode) => set({ viewMode }),
}));

/** ChatProvider（重）挂载时调用：会话状态按全新会话初始化（与迁移前 useState 重建等价）。 */
export function resetSessionStore(): void {
  liveIds.clear();
  isTyping = false;
  useSessionStore.setState({
    activeSessionId: null,
    messages: [],
    typing: false,
    chatTree: null,
    viewMode: 'linear',
    projectRefBySession: {},
  });
}

// ─── 会话 → 项目引用（§5.5）：与既有 sessionStorage 标记同生命周期持久化 ─────────
const PROJECT_REF_PREFIX = 'sally-session-project-ref:';

function readPersistedProjectRef(sessionId: string): SessionProjectRef | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(`${PROJECT_REF_PREFIX}${sessionId}`);
    return raw ? (JSON.parse(raw) as SessionProjectRef) : undefined;
  } catch {
    return undefined;
  }
}

/** 记录/清除会话所属项目引用（ref 为 undefined 时清除）。 */
export function setSessionProjectRef(sessionId: string, ref: SessionProjectRef | undefined): void {
  if (!sessionId) return;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (ref) sessionStorage.setItem(`${PROJECT_REF_PREFIX}${sessionId}`, JSON.stringify(ref));
      else sessionStorage.removeItem(`${PROJECT_REF_PREFIX}${sessionId}`);
    }
  } catch {
    /* 持久化失败不阻塞请求 */
  }
  useSessionStore.setState((state) => {
    const projectRefBySession = { ...state.projectRefBySession };
    if (ref) projectRefBySession[sessionId] = ref;
    else delete projectRefBySession[sessionId];
    return { projectRefBySession };
  });
}

/** 读取会话所属项目引用：内存态优先，刷新后回退 sessionStorage。 */
export function getSessionProjectRef(sessionId?: string): SessionProjectRef | undefined {
  if (!sessionId) return undefined;
  const inStore = useSessionStore.getState().projectRefBySession[sessionId];
  return inStore ?? readPersistedProjectRef(sessionId);
}

export const selectSessionMessages = (s: SessionState) => ({
  messages: s.messages,
  typing: s.typing,
  appendMsg: s.appendMsg,
  setTyping: s.setTyping,
  prependMsgs: s.prependMsgs,
  updateMsg: s.updateMsg,
  resetList: s.resetList,
  deleteMsg: s.deleteMsg,
});

export const selectSessionView = (s: SessionState) => ({
  viewMode: s.viewMode,
  setViewMode: s.setViewMode,
});

export type SessionMessagesSnapshot = ReturnType<typeof selectSessionMessages>;
export type SessionViewSnapshot = ReturnType<typeof selectSessionView>;
