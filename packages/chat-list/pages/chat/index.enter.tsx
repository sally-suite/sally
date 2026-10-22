import ChatPage from './chat-page';

/** Enterprise (enter): home = chat + read-only preview; Office edit opens in a new browser tab. */
export default function EnterpriseChatPage() {
    return <ChatPage editorOpenMode="external" />;
}
