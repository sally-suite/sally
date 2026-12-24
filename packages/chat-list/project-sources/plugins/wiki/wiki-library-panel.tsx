import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import WikiTab from 'chat-list/components/file-list-viewer/wiki-tab';
import { Button } from 'chat-list/components/ui/button';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { DataContextItem } from 'chat-list/types/plugin';
import type { SourceLibraryPanelProps } from 'chat-list/project-sources/types';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';
import { wikiPreviewHandleFromNavigatePath } from './wiki-preview-handles';
import {
    WorkspaceSplitColumnHeader,
    workspaceSplitColumnTitleClass,
} from 'chat-list/components/workspace-split-column-header';

function buildWikiContext(pagePaths: string[], sourceInstanceId: string): DataContextItem[] {
    return pagePaths.map((pagePath) => {
        const fullPath = `wiki/${pagePath}`;
        return {
            type: 'wiki_page',
            sourceInstanceId,
            data: { path: fullPath },
            hint: `The following project wiki page is being referenced: ${fullPath}. You can read it using file tools.`,
        };
    });
}

export default function WikiLibraryPanel(props: SourceLibraryPanelProps) {
    const { instance, onClose } = props;
    const preview = useWorkspacePreview();
    const { t } = useTranslation(['base']);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const [selectedWikiPages, setSelectedWikiPages] = useState<Set<string>>(new Set());

    const toggleWikiPageSelection = useCallback((pagePath: string) => {
        setSelectedWikiPages((prev) => {
            const next = new Set(prev);
            if (next.has(pagePath)) next.delete(pagePath);
            else next.add(pagePath);
            return next;
        });
    }, []);

    const handleAddWikiToChat = useCallback(() => {
        if (selectedWikiPages.size === 0) return;
        mergeDataContextItems?.(buildWikiContext(Array.from(selectedWikiPages), instance.id));
        setSelectedWikiPages(new Set());
    }, [mergeDataContextItems, selectedWikiPages]);

    return (
        <div className="h-full w-full border-r border-gray-200 dark:border-border bg-white dark:bg-card flex flex-col overflow-hidden">
            <WorkspaceSplitColumnHeader className="justify-between">
                <span className={workspaceSplitColumnTitleClass}>
                    {t('common.wiki', 'Wiki')}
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
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                <WikiTab
                    onPreviewFile={(path) => {
                        preview.openWorkspacePreview(
                            wikiPreviewHandleFromNavigatePath(instance.id, path),
                        );
                    }}
                    selectedPages={selectedWikiPages}
                    onToggleSelectPage={toggleWikiPageSelection}
                />
            </div>
            {selectedWikiPages.size > 0 && (
                <div className="flex-shrink-0 py-2 px-3 border-t dark:border-border space-y-1.5">
                    <div className="text-xs text-gray-500 dark:text-muted-foreground font-medium">
                        {t('common.selected_count_pages', 'Selected {{count}} pages', { count: selectedWikiPages.size })}
                    </div>
                    <div className="flex gap-2">
                        <Button variant="default" size="sm" className="flex-1 h-8" onClick={handleAddWikiToChat}>
                            {t('common.add_to_chat', 'Add to chat')}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 h-8"
                            onClick={() => setSelectedWikiPages(new Set())}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}