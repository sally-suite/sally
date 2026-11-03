import React, { useContext } from 'react';
import type { DocumentMessageAuthorLabelProps } from './index.tsx';
import Base from './index.tsx';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context.enter';
import { documentRoomMessagePosition } from 'chat-list/utils/document-room-message-layout.enter';
import { resolveMessageSenderHeader } from 'chat-list/utils/document-message-author';
import { UserContext } from 'chat-list/store/userContext';
import { cn } from 'chat-list/lib/utils';
import Avatar from 'chat-list/components/avatars';

/** Enterprise Room: align author row with message bubble (others left, self right). */
const DocumentMessageAuthorLabelEnter: React.FC<DocumentMessageAuthorLabelProps> = (props) => {
  const collab = useDocumentRoomCollab();
  const { user } = useContext(UserContext);
  const session = getDocumentSession();
  if (!collab?.enabled || !session?.browserSessionId || !user?.email) {
    return <Base {...props} />;
  }

  const header = resolveMessageSenderHeader(props.message, props.plugin);
  if (!header) return null;

  const align =
    props.message.position === 'right' || props.message.position === 'left'
      ? props.message.position
      : documentRoomMessagePosition(props.message, session.browserSessionId, user.email);

  return (
    <div
      className={cn(
        'flex max-w-full w-fit mb-0.5 px-1 text-[11px] leading-tight text-muted-foreground',
        align === 'right' ? 'self-end' : 'self-start',
      )}
    >
      <div className="inline-flex max-w-full items-center gap-1 min-w-0 flex-row" title={header.email || header.name}>
        <Avatar icon={header.icon} name={header.name} size="compact" nameClassName="max-w-[240px]" />
        {/* {header.email && (
          <span className="truncate max-w-[120px] opacity-70 text-[10px]" title={header.email}>
            {header.email}
          </span>
        )} */}
      </div>
    </div>
  );
};

export default DocumentMessageAuthorLabelEnter;
