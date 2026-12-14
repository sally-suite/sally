import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { SourcePreviewPanelProps } from 'chat-list/project-sources/types';
import AgentBrowserPanel from 'chat-list/components/agent-browser/agent-browser-panel.desk';
import useChatState from 'chat-list/hook/useChatState';
import { resolveAgentSessionId } from './resolve-agent-session-id';

export default function BrowserPreviewPanel(props: SourcePreviewPanelProps) {
    const { instance, onClose } = props;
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

    return (
        <div className="flex h-full w-full flex-col overflow-hidden bg-muted/20">
            <div className="flex shrink-0 items-center justify-between border-b px-3 py-2 dark:border-border">
                <span className="text-sm font-medium text-foreground">{title}</span>
                <button
                    type="button"
                    onClick={onClose}
                    className="text-xs text-muted-foreground hover:text-foreground"
                >
                    {t('common.close', 'Close')}
                </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col">
                <AgentBrowserPanel sessionId={sessionId} placeholderTitle={title} />
            </div>
        </div>
    );
}