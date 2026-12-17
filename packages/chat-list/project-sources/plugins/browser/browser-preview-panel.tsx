import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { SourcePreviewPanelProps } from 'chat-list/project-sources/types';
import AgentBrowserPanel from 'chat-list/components/agent-browser/agent-browser-panel.desk';
import BrowserPreviewChrome from 'chat-list/components/agent-browser/browser-preview-chrome.desk';
import useChatState from 'chat-list/hook/useChatState';
import { resolveAgentSessionId } from './resolve-agent-session-id';
import { hideDeskBrowserSession } from 'chat-list/utils/desk-browser-session';

export default function BrowserPreviewPanel(props: SourcePreviewPanelProps) {
    const { instance, onClose, project } = props;
    const { t } = useTranslation(['base']);
    const { plugin, chat } = useChatState() as {
        plugin?: { getServerSessionId?: () => string; conversationId?: string };
        chat?: { id?: string | number };
    };

    const sessionId = useMemo(
        () => resolveAgentSessionId(plugin, chat?.id),
        [plugin, chat?.id],
    );

    const title = instance.title || t('desk.agent_browser_source', 'Browser');

    const handleClose = () => {
        void hideDeskBrowserSession(sessionId);
        onClose();
    };

    const projectId = project?.id ?? 0;

    return (
        <div className="flex h-full w-full flex-col overflow-hidden bg-white dark:bg-card">
            <BrowserPreviewChrome
                sessionId={sessionId}
                projectId={projectId}
                onClose={handleClose}
            />
            <div className="flex min-h-0 flex-1 flex-col">
                <AgentBrowserPanel sessionId={sessionId} placeholderTitle={title} showHeader={false} />
            </div>
        </div>
    );
}