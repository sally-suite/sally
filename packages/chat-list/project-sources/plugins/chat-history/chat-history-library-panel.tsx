import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import SessionHistoryList from 'chat-list/components/session-history-list';
import type { SourceLibraryPanelProps } from 'chat-list/project-sources/types';
import {
    WorkspaceSplitColumnHeader,
    workspaceSplitColumnTitleClass,
} from 'chat-list/components/workspace-split-column-header';

export default function ChatHistoryLibraryPanel(props: SourceLibraryPanelProps) {
    const { onClose } = props;
    const { t } = useTranslation(['base']);
    return (
        <div className="h-full w-full border-r border-gray-200 dark:border-border bg-white dark:bg-card flex flex-col overflow-hidden">
            <WorkspaceSplitColumnHeader className="justify-between">
                <span className={workspaceSplitColumnTitleClass}>
                    {t('common.chat_history', 'Chat History')}
                </span>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded p-0.5 text-gray-400 hover:bg-gray-200 dark:hover:bg-accent"
                    title={t('common.close', 'Close')}
                >
                    <X className="h-4 w-4" />
                </button>
            </WorkspaceSplitColumnHeader>
            <div className="flex-1 min-h-0 overflow-hidden">
                <SessionHistoryList
                    showTitle={false}
                    onClose={onClose}
                    className="h-full overflow-y-auto px-3 py-2"
                />
            </div>
        </div>
    );
}
