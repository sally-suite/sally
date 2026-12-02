import React from 'react';
import ChatList from './index.tsx';
import { ProjectUrlSync } from 'chat-list/hook/useProjectUrlSync';

type ChatListProps = React.ComponentProps<typeof ChatList>;

/**
 * Desk / Office-plugin (`webpack.desk*`) entry: project home routes live on
 * createMemoryRouter (`/` and `/p/:ref/*`). ProjectPanel only navigates; this
 * mirrors sally-chat `ChatLayout` by mounting URL→project sync here because
 * plugin shells import `chat-list` directly instead of `pages/chat/layout`.
 */
function ChatListWithProjectSync(props: ChatListProps) {
  return (
    <>
      <ProjectUrlSync />
      <ChatList {...props} />
    </>
  );
}

export default ChatListWithProjectSync;