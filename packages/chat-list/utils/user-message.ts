import { IChatMessage } from 'chat-list/types/message';

export function isUserChatMessage(message: IChatMessage): boolean {
  return !message.role || message.role === 'user';
}
