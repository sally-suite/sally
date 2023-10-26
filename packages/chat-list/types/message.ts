import { MessageProps } from "@chatui/core";
import { Role } from "./chat";
import { MessageId } from "@chatui/core/lib/components/Message";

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
export interface IChatMessage extends MessageProps {
  to?: string;
  from?: {
    name: string,
    avatar: string,
  },
  role?: Role
}

export type ChatMessageWithoutId = Omit<IChatMessage, '_id'> & {
  _id?: MessageId;
};