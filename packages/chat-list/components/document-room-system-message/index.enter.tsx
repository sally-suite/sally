import React from 'react';
import { cn } from 'chat-list/lib/utils';
import { documentRoomSystemMessageText } from 'chat-list/utils/document-room-system-message.enter';
import type { IChatMessage } from 'chat-list/types/message';

/** Centered weak system line (agent.start, etc.) — document Room only. */
export function DocumentRoomSystemMessageLine({
  message,
  className,
}: {
  message: IChatMessage;
  className?: string;
}) {
  const text = documentRoomSystemMessageText(message);
  return (
    <p
      className={cn(
        'text-center text-[10px] leading-snug text-muted-foreground/90 px-3 py-1',
        className,
      )}
    >
      {text}
    </p>
  );
}
