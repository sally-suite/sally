import { GptModel, Role, ToolFunction } from "./chat";
import { DataContextItem } from "./plugin";

export type Sender = {
  name: string;
  avatar?: string;
  icon?: string;
}

export type ChatMessageType = 'text' | 'card' | 'image' | 'file' | 'video' | 'audio' | 'progress' | 'parts' | 'typing' | 'tool' | 'email';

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
  context?: string;
  contextItems?: DataContextItem[];
  tool?: ToolMessageMeta;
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
