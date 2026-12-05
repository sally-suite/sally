import React from 'react';
import { IChatMessage } from 'chat-list/types/message';
import { resolveMessageSenderHeader } from 'chat-list/utils/document-message-author';
import { cn } from 'chat-list/lib/utils';
import Avatar from 'chat-list/components/avatars';

export interface DocumentMessageAuthorLabelProps {
  message: IChatMessage;
  plugin?: { icon?: unknown; name?: string } | null;
}

/** Message list sender row — compact Avatar + name (same rules for all messages). */
const DocumentMessageAuthorLabel: React.FC<DocumentMessageAuthorLabelProps> = ({
  message,
  plugin,
}) => {
  const header = resolveMessageSenderHeader(message, plugin);
  if (!header) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex flex-row items-center gap-1 mb-0.5 px-1 text-[11px] leading-tight text-muted-foreground',
        header.align === 'right' ? 'justify-end' : 'justify-start',
      )}
    >
      <Avatar icon={header.icon} name={header.name} size="compact" />
      {header.email && (
        <span className="truncate max-w-[140px] opacity-70" title={header.email}>
          {header.email}
        </span>
      )}
    </div>
  );
};

export default DocumentMessageAuthorLabel;
