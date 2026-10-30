import React, { useContext } from 'react';
import BaseMessage from './index.tsx';
import type { IChatMessage } from 'chat-list/types/message';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context.enter';
import { isOwnDocumentRoomUserMessage } from 'chat-list/utils/document-room-message-layout.enter';
import { isDocumentRoomSystemMessage } from 'chat-list/utils/document-room-system-message.enter';
import { UserContext } from 'chat-list/store/userContext';

interface MessageProps {
  message: IChatMessage;
  timestamp: string;
  renderMessageContent?: (msg: IChatMessage) => React.ReactNode;
}

/** Enterprise: message id for unread observer; Room hides default user hover toolbar. */
const MessageEnter: React.FC<MessageProps> = (props) => {
  const collab = useDocumentRoomCollab();
  const { user } = useContext(UserContext);
  const session = getDocumentSession();
  const own =
    session?.browserSessionId && user?.email
      ? isOwnDocumentRoomUserMessage(props.message, user.email, session.browserSessionId)
      : props.message.role === 'user' && props.message.position === 'right';

  /** Room: others → reply row in content; own → default add-prompt / copy / edit. */
  const hideUserQuickActions =
    session?.chatMode === 'room' &&
    Boolean(collab?.enabled) &&
    props.message.role === 'user' &&
    props.message.type === 'text' &&
    !own;

  if (isDocumentRoomSystemMessage(props.message)) {
    return (
      <div data-message-id={props.message._id} className="group w-full">
        <div className="message w-full flex justify-center [&_.message-main]:max-w-full [&_.message-inner]:flex [&_.message-inner]:justify-center">
          <BaseMessage {...props} hideUserQuickActions />
        </div>
      </div>
    );
  }

  return (
    <div data-message-id={props.message._id} className="group">
      <BaseMessage {...props} hideUserQuickActions={hideUserQuickActions} />
    </div>
  );
};

export default MessageEnter;
