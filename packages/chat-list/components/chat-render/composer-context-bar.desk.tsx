import ComposerContextBar from 'chat-list/components/chat-render/composer-context-bar-base';
import useChatState from 'chat-list/hook/useChatState';
import React from 'react';

/**
 * Desk variant of the composer context bar. The Local/Cloud switch is only
 * rendered when a cloud (enterprise server) session is connected; otherwise
 * the bar behaves like the standard version (local projects only).
 */
export default function ComposerContextBarDesk() {
    const { user } = useChatState();
    const connectedToCloud = !!user?.isRemoteAuthenticated;
    return <ComposerContextBar showBackendToggle={connectedToCloud} groupRemoteBySource={connectedToCloud} />;
}
