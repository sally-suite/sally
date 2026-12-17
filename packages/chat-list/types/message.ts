import { GptModel, Role, ToolFunction } from "./chat";
import { DataContextItem } from "./plugin";
import type { ThinkingMessagePayload } from "./message-payloads";
import type { DocumentAgentImplicitIntent } from "chat-list/utils/document-collaboration";

export type Sender = {
  name: string;
  avatar?: string;
  icon?: string;
  email?: string;
}

export type ChatMessageType =
  | 'text'
  | 'card'
  | 'thinking'
  | 'image'
  | 'file'
  | 'video'
  | 'audio'
  | 'progress'
  | 'parts'
  | 'typing'
  | 'tool'
  | 'email';

/**
 * Used in API , server datebase entity 
 */
export interface IMessageEntity {
  id?: string | number;
  conversationId: string | number;
  senderId: string | number;
  email: string;
  content: string;
  timestamp: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Used in chat ui
 */
export interface ToolMessageMeta {
  status: 'running' | 'success' | 'failed';
  /** Wire tool name (e.g. file_read, mcp__x__y). */
  name: string;
  /** Human display name (tool displayName / formatDisplayName). */
  title?: string;
  /** Collapsed single-line summary (from the tool-summary registry). */
  summary?: string;
  /** Raw arguments JSON as sent by the model. */
  args?: string;
  /** Full result (untruncated; display layers clamp). May be a string or structured object. */
  result?: string | object;
  durationMs?: number;
  /** Freeform body for non-CLI tool messages (code editors etc.). */
  text?: string;
}

/**
 * Token usage of one agent-loop turn, as reported by the model.
 *
 * Naming mirrors the DeepSeek Harness `TokenUsage` contract. `promptTokens`
 * follows the OpenAI-compatible wire convention (cache hits are a SUBSET of
 * the prompt count); `cacheReadTokens` is the cached portion and stays
 * `undefined` when the model/gateway does not report it, so the UI can tell
 * "unsupported" apart from "0% hit".
 */
export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** Model calls accumulated into this usage. */
  calls: number;
  /** Cached input tokens (prompt subset); undefined = not reported upstream. */
  cacheReadTokens?: number;
}

/**
 * Used in chat ui
 */
export interface IChatMessage {

  _id: string;
  type?: ChatMessageType;
  content?: string | React.ReactNode | any;
  to?: string;
  mentions?: string[];
  from?: Sender,
  role?: Role,
  position?: 'left' | 'right' | 'center' | 'pop';
  createdAt?: number;
  hasTime?: boolean;
  files?: File[];
  text?: string;
  card?: React.ReactNode;
  /**
   * 服务端持久化的可还原卡片（如审批卡）：仅含 registry 名 + 序列化
   * props，不含 React 元素。恢复会话时消息列表经 card-registry 重新
   * 渲染为交互卡（live 卡片消息走 content 里的 React 元素，不用本字段）。
   */
  serverCard?: { name: string; data?: any };
  context?: string;
  /** Document workspace: tab that originated this message (P2 thread sync). */
  documentBrowserSessionId?: string;
  /** Document thread: account that authored this message (user turns). */
  documentAuthorEmail?: string;
  /** Enterprise document room: explicit @ targets by email (room human mentions). */
  documentMentionEmails?: string[];
  /** Enterprise document room: reply target message id. */
  documentReplyToMessageId?: string;
  /** Enterprise document room: quoted preview for reply UI. */
  documentQuotePreview?: { authorLabel: string; text: string };
  /**
   * Document workspace: structured follow-up to AI (mdflow button, error retry).
   * Triggers agent in Room multi-user without @mention; not required on thread API.
   */
  documentAgentImplicitIntent?: DocumentAgentImplicitIntent;
  contextItems?: DataContextItem[];
  tool?: ToolMessageMeta;
  /** Serializable thinking / reasoning UI (replaces React-in-card for sync). */
  thinking?: ThinkingMessagePayload;
  /** Token usage of the agent-loop turn that produced this assistant message. */
  usage?: TokenUsage;
}


export interface IChatOptions {
  model?: GptModel;
  stream: boolean;
  tools?: ToolFunction[];
  maxMemoryLength?: number;
}


export type IChatMessages = IChatMessage[];

export type ChatMessageWithoutId = Omit<IChatMessage, '_id'> & {
  _id?: string;
};

export interface QuickReplyItem {
  name: string;
  tip?: string;
  code?: string;
  icon?: string;
  img?: string;
  isNew?: boolean;
  isHighlight?: boolean;
  element?: React.ReactNode;
  onRemove?: (code: string) => void;
}
export interface QuickReplyProps {
  item: QuickReplyItem;
  index: number;
  onClick: (item: QuickReplyItem, index: number) => void;
}
