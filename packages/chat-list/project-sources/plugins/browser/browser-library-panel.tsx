import React, { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import type { SourceLibraryPanelProps } from 'chat-list/project-sources/types';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';
import BrowserHistorySidebar from './browser-history-sidebar';
import { buildBrowserEmbedPreviewHandle } from './browser-preview-handles';
import { resolveAgentSessionId } from './resolve-agent-session-id';

export default function BrowserLibraryPanel(props: SourceLibraryPanelProps) {
    const { instance, onClose, project } = props;
    const { t } = useTranslation(['base']);
    const preview = useWorkspacePreview();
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

    useEffect(() => {
        preview.openWorkspacePreview(buildBrowserEmbedPreviewHandle(instance.id));
    }, [instance.id, preview]);

    const ensurePreviewOpen = () => {
        preview.openWorkspacePreview(buildBrowserEmbedPreviewHandle(instance.id));
    };

    return (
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
                <div className="min-h-0 flex-1">
                    <BrowserHistorySidebar
                        projectId={projectId}
                        sessionId={sessionId}
                        className="h-full w-full border-r-0"
                        onBeforeNavigate={ensurePreviewOpen}
                    />
                </div>
        </div>
    );
}