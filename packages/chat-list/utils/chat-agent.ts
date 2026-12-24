import { IChatPlugin } from 'chat-list/types/plugin';

/** Stop 当前 Agent：优先走队列 pause + plugin.stop（ChatContext.stopAgent） */
export function stopChatAgent(
  stopAgent: (() => void) | undefined,
  plugin: IChatPlugin | null | undefined
) {
  if (stopAgent) {
    stopAgent();
    return;
  }
  plugin?.stop();
}
