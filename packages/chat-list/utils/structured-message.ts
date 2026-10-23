import { Role } from 'chat-list/types/chat';
import { ChatMessageWithoutId, IChatMessage } from 'chat-list/types/message';
import { ThinkingMessagePayload } from 'chat-list/types/message-payloads';
import { uuid } from 'chat-list/utils/common';

export function buildThinkingMessage(
  payload: ThinkingMessagePayload,
  role: Role = 'assistant',
): IChatMessage {
  return {
    _id: uuid(),
    type: 'thinking',
    thinking: payload,
    content: payload.content,
    text: payload.content,
    role,
    position: role === 'user' ? 'right' : 'left',
    mentions: [],
  };
}

export type ThinkingMessageHandle = {
  delete: () => void;
  update: (message: string) => void;
  succeeded: (message: string) => void;
  failed: (error: string) => void;
};

/** Live thinking row for agent loop (JSON-serializable, document-thread safe). */
export function createThinkingMessageHandle(
  initialContent: string,
  doAppend: (m: IChatMessage) => void,
  doUpdate: (id: string, m: ChatMessageWithoutId) => void,
  deleteMsg: (id: string) => void,
): ThinkingMessageHandle {
  const startTime = Date.now();
  const msg = buildThinkingMessage({
    status: 'running',
    content: initialContent,
    startTime,
  });
  doAppend(msg);

  let thinking: ThinkingMessagePayload = { ...msg.thinking! };

  const sync = () => {
    doUpdate(msg._id, {
      type: 'thinking',
      thinking,
      content: thinking.content,
      text: thinking.content,
      role: 'assistant',
      position: 'left',
    });
  };

  return {
    delete() {
      deleteMsg(msg._id);
    },
    update(message: string) {
      thinking = { ...thinking, status: 'running', content: message, startTime };
      sync();
    },
    succeeded(message: string) {
      const duration = ((Date.now() - startTime) / 1000).toFixed(0) + 's';
      thinking = { ...thinking, status: 'success', content: message, time: duration, startTime };
      sync();
    },
    failed(error: string) {
      const duration = ((Date.now() - startTime) / 1000).toFixed(0) + 's';
      thinking = { ...thinking, status: 'failed', content: error, time: duration, startTime };
      sync();
    },
  };
}
