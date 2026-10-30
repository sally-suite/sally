import React from 'react';
import { DocumentChatModeSwitch } from 'chat-list/components/document-chat-mode-gate';
import type { DocumentChatMode } from 'chat-list/utils/document-collaboration';

/** Document workspace header: room / solo switch (online count only; unread → list top bar). */
export function DocumentWorkspaceModeSwitch({
  mode,
  onChange,
  onlineCount,
}: {
  mode: DocumentChatMode;
  onChange: (mode: DocumentChatMode) => void;
  onlineCount?: number;
}) {
  return (
    <DocumentChatModeSwitch mode={mode} onChange={onChange} onlineCount={onlineCount} />
  );
}
