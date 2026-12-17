import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Loader2 } from 'lucide-react';
import EndNoteTab from 'chat-list/components/file-list-viewer/endnote-tab';
import { Button } from 'chat-list/components/ui/button';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useAlert } from 'chat-list/components/ui/use-alert';
import type { EndNoteItem } from 'chat-list/service/endnote';
import type { SourceLibraryPanelProps } from 'chat-list/project-sources/types';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';
import { buildEndNoteContextItems } from './endnote-chat-context';
import { buildEndNoteAttachmentPreviewHandle } from './endnote-preview-handles';
import {
    WorkspaceSplitColumnHeader,
    workspaceSplitColumnTitleClass,
} from 'chat-list/components/workspace-split-column-header';

export default function EndNoteLibraryPanel(props: SourceLibraryPanelProps) {
    const { instance, onClose } = props;
    const preview = useWorkspacePreview();
    const { t } = useTranslation(['base']);
    const { showAlert } = useAlert();
    const currentProject = useProjectStore((s) => s.currentProject);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const projectId = currentProject?.id ?? 0;

    const [selectedItems, setSelectedItems] = useState<Map<string, EndNoteItem>>(new Map());
    const [adding, setAdding] = useState(false);
    const [progress, setProgress] = useState('');

    const toggleSelection = useCallback((item: EndNoteItem) => {
        setSelectedItems((prev) => {
            const updated = new Map(prev);
            if (updated.has(item.id)) updated.delete(item.id);
            else updated.set(item.id, item);
            return updated;
        });
    }, []);

    const handleAddToChat = useCallback(async () => {
        if (selectedItems.size === 0 || adding) return;
        setAdding(true);
        const items = Array.from(selectedItems.values());
        setProgress(t('common.downloading_reference_progress', 'Downloading reference {{count}}/{{total}}...', {
            count: 1,
            total: items.length,
        }));
        try {
            const { items: contextItems, downloaded, noAttachment, failed } = await buildEndNoteContextItems(
                projectId,
                items,
                instance.id,
            );
            if (contextItems.length > 0) {
                mergeDataContextItems?.(contextItems);
            }
            setSelectedItems(new Map());
            const fallbackCount = noAttachment + failed;
            if (fallbackCount > 0) {
                showAlert({
                    title: t('common.endnote_partial_added', 'References Added'),
                    description: failed > 0
                        ? t('common.endnote_download_failed_desc', '{{downloaded}} PDF(s) copied. {{fallback}} reference(s) were added as metadata only — the assistant can still use EndNote MCP tools.', { downloaded, fallback: fallbackCount })
                        : t('common.endnote_no_attachment_desc', '{{downloaded}} PDF(s) copied. {{noAttachment}} reference(s) have no local PDF — use EndNote MCP tools.', { downloaded, noAttachment }),
                    confirmText: t('common.got_it', 'Got it'),
                });
            }
        } catch (error) {
            console.error('Failed to add EndNote items to chat:', error);
            showAlert({
                title: t('common.add_to_chat_failed', 'Add to Chat Failed'),
                description: t('common.add_to_chat_failed_desc', 'Failed to prepare the selected references. Please try again.'),
                confirmText: t('common.got_it', 'Got it'),
            });
        } finally {
            setAdding(false);
            setProgress('');
        }
    }, [adding, selectedItems, projectId, instance.id, mergeDataContextItems, showAlert, t]);

    return (
        <div className="h-full w-full border-r border-gray-200 dark:border-border bg-white dark:bg-card flex flex-col overflow-hidden">
            <WorkspaceSplitColumnHeader className="justify-between">
                <span className={workspaceSplitColumnTitleClass}>
                    {t('common.endnote', 'EndNote')}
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
                <EndNoteTab
                    onPreviewFile={(path, meta) => {
                        preview.openWorkspacePreview(
                            buildEndNoteAttachmentPreviewHandle(instance.id, path, meta),
                        );
                    }}
                    selectedItems={new Set(selectedItems.keys())}
                    onToggleSelectItem={toggleSelection}
                />
            </div>
            {selectedItems.size > 0 && (
                <div className="flex-shrink-0 py-2 px-3 border-t dark:border-border space-y-1.5">
                    <div className="text-xs text-gray-500 dark:text-muted-foreground font-medium">
                        {adding
                            ? progress
                            : t('common.selected_count_references', 'Selected {{count}} references', { count: selectedItems.size })}
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="default"
                            size="sm"
                            className="flex-1 h-8"
                            onClick={() => void handleAddToChat()}
                            disabled={adding}
                        >
                            {adding && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            {t('common.add_to_chat', 'Add to chat')}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 h-8"
                            onClick={() => setSelectedItems(new Map())}
                            disabled={adding}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}