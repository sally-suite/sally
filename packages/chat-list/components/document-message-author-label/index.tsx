import React from 'react';
import { Bot } from 'lucide-react';
import { IChatMessage } from 'chat-list/types/message';
import { getDocumentMessageAuthorDisplay } from 'chat-list/utils/document-message-author';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { cn } from 'chat-list/lib/utils';

export interface DocumentMessageAuthorLabelProps {
  message: IChatMessage;
}

/**
 * Multi-user document workspace: show who sent each shared message.
 */
const DocumentMessageAuthorLabel: React.FC<DocumentMessageAuthorLabelProps> = ({ message }) => {
  const session = getDocumentSession();
  if (!session || (session.onlineCount ?? 1) <= 1) {
    return null;
  }
  if (message.type === 'typing' || message.type === 'tool' || message.type === 'thinking') {
    return null;
  }

  const { label, email, isAssistant } = getDocumentMessageAuthorDisplay(message);
  const isRight = message.position === 'right' || message.role === 'user';

  return (
    <div
      className={cn(
        'flex items-center gap-1 px-1 mb-0.5 text-[11px] text-muted-foreground',
        isRight ? 'justify-end' : 'justify-start',
      )}
    >
      {isAssistant && <Bot className="h-3 w-3 shrink-0 opacity-70" aria-hidden />}
      <span className="font-medium text-foreground/80">{label}</span>
      {!isAssistant && email && email !== label && (
        <span className="truncate max-w-[140px] opacity-70" title={email}>{email}</span>
      )}
      {isAssistant && (
        <span className="text-[10px] uppercase tracking-wide opacity-60">AI</span>
      )}
    </div>
  );
};

export default DocumentMessageAuthorLabel;
