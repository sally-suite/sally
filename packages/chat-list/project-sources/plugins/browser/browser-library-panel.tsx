import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import type { SourceLibraryPanelProps } from 'chat-list/project-sources/types';
import AgentBrowserPanel from 'chat-list/components/agent-browser/agent-browser-panel.desk';
import BrowserHistorySidebar from './browser-history-sidebar';
import { BrowserNavigateHost } from './browser-navigate-host';

function resolveAgentSessionId(plugin: unknown, chatId: unknown): string {
    const p = plugin as { getServerSessionId?: () => string; conversationId?: string } | null | undefined;
    if (p?.getServerSessionId) {
        return p.getServerSessionId();
    }
    if (p?.conversationId) return String(p.conversationId);
    if (chatId != null && chatId !== '') return String(chatId);
    return 'sally-default';
}

export default function BrowserLibraryPanel(props: SourceLibraryPanelProps) {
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

    const projectId = project?.id ?? 0;
    const title = instance.title || t('desk.agent_browser_source', 'Browser');

    return (
        <>
            <BrowserNavigateHost />
            <div className="flex h-full w-full flex-col overflow-hidden border-r border-gray-200 bg-white dark:border-border dark:bg-card">
                <div className="flex shrink-0 items-center justify-between border-b px-2 py-2 dark:border-border">
                    <span className="text-sm font-semibold text-gray-800 dark:text-foreground">{title}</span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded p-0.5 text-gray-400 hover:bg-gray-200 dark:hover:bg-accent"
                        title={t('common.close', 'Close')}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="flex min-h-0 flex-1 flex-row">
                    <BrowserHistorySidebar projectId={projectId} sessionId={sessionId} />
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                        <AgentBrowserPanel sessionId={sessionId} placeholderTitle={title} />
                    </div>
                </div>
            </div>
        </>
    );
}