import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import ZoteroTab from 'chat-list/components/file-list-viewer/zotero-tab';
import type { SourceLibraryPanelProps } from 'chat-list/project-sources/types';

export default function ZoteroLibraryPanel(props: SourceLibraryPanelProps) {
    const { onClose, onOpenProjectFilePreview } = props;
    const { t } = useTranslation(['base']);

    return (
        <div className="h-full w-full border-r border-gray-200 dark:border-border bg-white dark:bg-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-2 py-2 border-b dark:border-border shrink-0">
                <span className="text-sm font-semibold text-gray-800 dark:text-foreground">
                    {t('common.zotero', 'Zotero')}
                </span>
                <button
                    type="button"
                    onClick={onClose}
                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400"
                    title={t('common.close', 'Close')}
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
                <ZoteroTab onPreviewFile={onOpenProjectFilePreview} />
            </div>
        </div>
    );
}