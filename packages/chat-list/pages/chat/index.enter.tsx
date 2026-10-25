import ChatPage from './chat-page';
import { ProjectUrlSync } from 'chat-list/hook/useProjectUrlSync.enter';

/** Enterprise (enter): home = chat + read-only preview; Office edit opens in a new browser tab. */
export default function EnterpriseChatPage() {
    return (
        <>
            <ProjectUrlSync />
            <ChatPage editorOpenMode="external" />
        </>
    );
}
