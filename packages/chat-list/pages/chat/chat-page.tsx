import React from 'react';
import ChatLayout from './layout';
import ChatWorkspace, { ChatPageLayoutMode, ChatWorkspaceProps, EditorOpenMode } from './chat-workspace';

/**
 * Backward-compatible full chat page.
 *
 * Other apps (note, references, ...) render `<Chat />` directly without the
 * chat-app router, so this composes the persistent shell (ChatLayout) with the
 * chat content (ChatWorkspace). Inside the chat app the shell is provided by
 * the layout route instead.
 */
export type { ChatPageLayoutMode, EditorOpenMode };
export type ChatPageProps = ChatWorkspaceProps;

export default function ChatPage(props: ChatPageProps) {
    return (
        <ChatLayout>
            <ChatWorkspace {...props} />
        </ChatLayout>
    );
}
