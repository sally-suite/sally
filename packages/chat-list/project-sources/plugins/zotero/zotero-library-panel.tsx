import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Loader2 } from 'lucide-react';
import ZoteroTab from 'chat-list/components/file-list-viewer/zotero-tab';
import { Button } from 'chat-list/components/ui/button';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useAlert } from 'chat-list/components/ui/use-alert';
import type { ZoteroItem } from 'chat-list/service/zotero';
import type { SourceLibraryPanelProps } from 'chat-list/project-sources/types';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';
import { buildZoteroContextItems } from './zotero-chat-context';
import { buildZoteroAttachmentPreviewHandle } from './zotero-preview-handles';
import {
    WorkspaceSplitColumnHeader,
    workspaceSplitColumnTitleClass,
} from 'chat-list/components/workspace-split-column-header';

export default function ZoteroLibraryPanel(props: SourceLibraryPanelProps) {
    const { instance, onClose } = props;
    const preview = useWorkspacePreview();
    const { t } = useTranslation(['base']);
    const { showAlert } = useAlert();
    const currentProject = useProjectStore((s) => s.currentProject);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const projectId = currentProject?.id ?? 0;

    const [selectedZoteroItems, setSelectedZoteroItems] = useState<Map<string, ZoteroItem>>(new Map());
    const [addingZotero, setAddingZotero] = useState(false);
    const [zoteroProgress, setZoteroProgress] = useState('');

    const toggleZoteroItemSelection = useCallback((item: ZoteroItem) => {
        setSelectedZoteroItems((prev) => {
            const updated = new Map(prev);
            if (updated.has(item.key)) updated.delete(item.key);
            else updated.set(item.key, item);
            return updated;
        });
    }, []);

    const handleAddZoteroToChat = useCallback(async () => {
        if (selectedZoteroItems.size === 0 || addingZotero) return;
        setAddingZotero(true);
        const items = Array.from(selectedZoteroItems.values());
        setZoteroProgress(t('common.downloading_reference_progress', 'Downloading reference {{count}}/{{total}}...', {
            count: 1,
            total: items.length,
        }));
        try {
            const { items: contextItems, downloaded, noAttachment, failed } = await buildZoteroContextItems(
                projectId,
                items,
                instance.id,
            );
            if (contextItems.length > 0) {
                mergeDataContextItems?.(contextItems);
            }
            setSelectedZoteroItems(new Map());
            const fallbackCount = noAttachment + failed;
            if (fallbackCount > 0) {
                showAlert({
                    title: t('common.zotero_partial_added', 'References Added'),
                    description: failed > 0
                        ? t('common.zotero_download_failed_desc', '{{downloaded}} attachment(s) downloaded. {{fallback}} item(s) could not be downloaded and were added as metadata only — the assistant can still look them up with the Zotero tools.', { downloaded, fallback: fallbackCount })
                        : t('common.zotero_no_attachment_desc', '{{downloaded}} attachment(s) downloaded. {{noAttachment}} item(s) have no downloadable attachment and were added as metadata — the assistant can look them up with the Zotero tools.', { downloaded, noAttachment }),
                    confirmText: t('common.got_it', 'Got it'),
                });
            }
        } catch (error) {
            console.error('Failed to add Zotero items to chat:', error);
            showAlert({
                title: t('common.add_to_chat_failed', 'Add to Chat Failed'),
                description: t('common.add_to_chat_failed_desc', 'Failed to prepare the selected references. Please try again.'),
                confirmText: t('common.got_it', 'Got it'),
            });
        } finally {
            setAddingZotero(false);
            setZoteroProgress('');
        }
    }, [addingZotero, selectedZoteroItems, projectId, instance.id, mergeDataContextItems, showAlert, t]);

    return (
        <div className="h-full w-full border-r border-gray-200 dark:border-border bg-white dark:bg-card flex flex-col overflow-hidden">
            <WorkspaceSplitColumnHeader className="justify-between">
                <span className={workspaceSplitColumnTitleClass}>
                    {t('common.zotero', 'Zotero')}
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
                <ZoteroTab
                    onPreviewFile={(path, meta) => {
                        preview.openWorkspacePreview(
                            buildZoteroAttachmentPreviewHandle(instance.id, path, meta),
                        );
                    }}
                    selectedItems={new Set(selectedZoteroItems.keys())}
                    onToggleSelectItem={toggleZoteroItemSelection}
                />
            </div>
            {selectedZoteroItems.size > 0 && (
                <div className="flex-shrink-0 py-2 px-3 border-t dark:border-border space-y-1.5">
                    <div className="text-xs text-gray-500 dark:text-muted-foreground font-medium">
                        {addingZotero
                            ? zoteroProgress
                            : t('common.selected_count_references', 'Selected {{count}} references', { count: selectedZoteroItems.size })}
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="default"
                            size="sm"
                            className="flex-1 h-8"
                            onClick={() => void handleAddZoteroToChat()}
                            disabled={addingZotero}
                        >
                            {addingZotero && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            {t('common.add_to_chat', 'Add to chat')}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 h-8"
                            onClick={() => setSelectedZoteroItems(new Map())}
                            disabled={addingZotero}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}