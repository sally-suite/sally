import { useEffect, useState } from 'react';
import {
  type DocumentChatMode,
  needsDocumentChatModeChoice,
} from 'chat-list/utils/document-collaboration';

export type DocumentChatModeState = DocumentChatMode | 'pending';

export function useDocumentChatMode(onlineCount: number) {
  const [chatMode, setChatMode] = useState<DocumentChatModeState>('pending');

  useEffect(() => {
    if (onlineCount < 1) return;
    if (!needsDocumentChatModeChoice(onlineCount)) {
      setChatMode((prev) => (prev === 'pending' ? 'room' : prev));
    }
  }, [onlineCount]);

  const resolvedMode: DocumentChatMode | null =
    chatMode === 'pending' ? null : chatMode;

  const waitingPresence = chatMode === 'pending' && onlineCount < 1;
  const showGate =
    chatMode === 'pending' && needsDocumentChatModeChoice(onlineCount);

  return {
    chatMode,
    setChatMode,
    resolvedMode,
    waitingPresence,
    showGate,
  };
}
