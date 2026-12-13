import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Loader2, X } from 'lucide-react';
import FileListViewer from 'chat-list/components/file-list-viewer';
import WikiTab from 'chat-list/components/file-list-viewer/wiki-tab';
import ZoteroTab from 'chat-list/components/file-list-viewer/zotero-tab';
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'chat-list/components/ui/tabs';
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import { getProjectSourcePlugin } from 'chat-list/project-sources/registry';
import type { ProjectSourceBuild, ProjectSourceInstance } from 'chat-list/project-sources/types';
import { DataContextItem } from 'chat-list/types/plugin';
import type { ZoteroItem } from 'chat-list/service/zotero';
import { buildZoteroContextItems } from 'chat-list/project-sources/plugins/zotero/zotero-chat-context';
import { useAlert } from 'chat-list/components/ui/use-alert';

function detectBuild(): ProjectSourceBuild {
    if (typeof window !== 'undefined' && (window as { electronAPI?: unknown }).electronAPI) {
        return 'desk';
    }
    return 'enter';
}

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

export interface ProjectContentPickerProps {
    className?: string;
    hideHeader?: boolean;
    hideUpload?: boolean;
    onClose?: () => void;
    closeOnAdd?: boolean;
    onPickFiles?: (paths: string[]) => void;
    imageOnly?: boolean;
    confirmLabel?: string;
}

type ComposerSourceTab = {
    id: string;
    typeId: string;
    instance: ProjectSourceInstance;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
};

function WikiComposerPickPanel(props: {
    instance: ProjectSourceInstance;
    onDone?: () => void;
}) {
    const { instance, onDone } = props;
    const { t } = useTranslation(['base']);
    const { mergeDataContextItems } = useChatState();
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
        onDone?.();
    }, [mergeDataContextItems, selectedWikiPages, instance.id, onDone]);

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <WikiTab
                    selectedPages={selectedWikiPages}
                    onToggleSelectPage={toggleWikiPageSelection}
                />
            </div>
            {selectedWikiPages.size > 0 && (
                <div className="flex-shrink-0 space-y-1.5 border-t px-3 py-2 dark:border-border">
                    <div className="text-xs font-medium text-gray-500 dark:text-muted-foreground">
                        {t('common.selected_count_pages', 'Selected {{count}} pages', { count: selectedWikiPages.size })}
                    </div>
                    <div className="flex gap-2">
                        <Button variant="default" size="sm" className="h-8 flex-1" onClick={handleAddWikiToChat}>
                            {t('common.add_to_chat', 'Add to chat')}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-8 flex-1"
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

function ZoteroComposerPickPanel(props: {
    instance: ProjectSourceInstance;
    onDone?: () => void;
}) {
    const { instance, onDone } = props;
    const { t } = useTranslation(['base']);
    const { showAlert } = useAlert();
    const { currentProject, mergeDataContextItems } = useChatState();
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
            onDone?.();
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
    }, [addingZotero, selectedZoteroItems, projectId, instance.id, mergeDataContextItems, showAlert, t, onDone]);

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <ZoteroTab
                    selectedItems={new Set(selectedZoteroItems.keys())}
                    onToggleSelectItem={toggleZoteroItemSelection}
                />
            </div>
            {selectedZoteroItems.size > 0 && (
                <div className="flex-shrink-0 space-y-1.5 border-t px-3 py-2 dark:border-border">
                    <div className="text-xs font-medium text-gray-500 dark:text-muted-foreground">
                        {addingZotero
                            ? zoteroProgress
                            : t('common.selected_count_references', 'Selected {{count}} references', { count: selectedZoteroItems.size })}
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="default"
                            size="sm"
                            className="h-8 flex-1"
                            disabled={addingZotero}
                            onClick={() => void handleAddZoteroToChat()}
                        >
                            {addingZotero && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            {t('common.add_to_chat', 'Add to chat')}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-8 flex-1"
                            disabled={addingZotero}
                            onClick={() => setSelectedZoteroItems(new Map())}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

/**
 * Composer / dialog content picker: core Files + tabs for installed project sources (wiki, zotero, …).
 * Pick mode (`onPickFiles`) keeps Files only — wiki/zotero do not apply to image pick flows.
 */
export default function ProjectContentPicker(props: ProjectContentPickerProps) {
    const {
        className,
        hideUpload,
        onClose,
        closeOnAdd,
        onPickFiles,
        imageOnly,
        confirmLabel,
    } = props;
    const { t } = useTranslation(['base']);
    const { currentProject } = useChatState();
    const { plugins } = useProjectSourcePlugins();
    const build = detectBuild();

    const sourceTabs = useMemo((): ComposerSourceTab[] => {
        if (onPickFiles || !currentProject) return [];
        const catalogCtx = { build, project: currentProject };
        const tabs: ComposerSourceTab[] = [];
        for (const inst of plugins) {
            const plugin = getProjectSourcePlugin(inst.typeId);
            if (!plugin) continue;
            if (!plugin.isAvailableInCatalog(catalogCtx)) continue;
            if (inst.typeId !== 'wiki' && inst.typeId !== 'zotero') continue;
            const Icon = plugin.meta.icon;
            tabs.push({
                id: inst.id,
                typeId: inst.typeId,
                instance: inst,
                label: inst.title || t(plugin.meta.labelKey, inst.typeId),
                icon: Icon,
            });
        }
        return tabs;
    }, [plugins, currentProject, build, onPickFiles, t]);

    const showSourceTabs = sourceTabs.length > 0;
    const [activeTab, setActiveTab] = useState('files');

    const filesPanel = (
        <FileListViewer
            hideHeader
            hideUpload={hideUpload}
            embedInContentPicker
            className="min-h-0 flex-1 overflow-hidden"
            onClose={onClose}
            closeOnAdd={closeOnAdd}
            onPickFiles={onPickFiles}
            imageOnly={imageOnly}
            confirmLabel={confirmLabel}
        />
    );

    const closeButton = onClose ? (
        <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-accent dark:hover:text-foreground"
            title={t('common.close', 'Close')}
        >
            <X className="h-4 w-4" />
        </button>
    ) : null;

    return (
        <div className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', className)}>
            <Tabs
                value={activeTab}
                onValueChange={setActiveTab}
                className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden"
            >
                <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2 dark:border-border">
                    {showSourceTabs ? (
                        <TabsList className="h-9 min-w-0 flex-1 justify-start gap-0.5 bg-muted/60 p-0.5">
                            <TabsTrigger value="files" className="h-7 gap-1.5 px-2.5 text-xs">
                                <FolderOpen className="h-3.5 w-3.5 opacity-70" />
                                {t('common.files', 'Files')}
                            </TabsTrigger>
                            {sourceTabs.map((tab) => {
                                const Icon = tab.icon;
                                return (
                                    <TabsTrigger key={tab.id} value={tab.id} className="h-7 gap-1.5 px-2.5 text-xs">
                                        <Icon className="h-3.5 w-3.5 opacity-70" />
                                        <span className="max-w-[8rem] truncate">{tab.label}</span>
                                    </TabsTrigger>
                                );
                            })}
                        </TabsList>
                    ) : (
                        <span className="min-w-0 flex-1 text-sm font-semibold text-gray-800 dark:text-foreground">
                            {t('common.files', 'Files')}
                        </span>
                    )}
                    {closeButton}
                </div>
                <TabsContent
                    value="files"
                    className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
                >
                    {filesPanel}
                </TabsContent>
                {showSourceTabs && sourceTabs.map((tab) => (
                    <TabsContent
                        key={tab.id}
                        value={tab.id}
                        className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
                    >
                        {tab.typeId === 'wiki' && (
                            <WikiComposerPickPanel instance={tab.instance} onDone={closeOnAdd ? onClose : undefined} />
                        )}
                        {tab.typeId === 'zotero' && (
                            <ZoteroComposerPickPanel instance={tab.instance} onDone={closeOnAdd ? onClose : undefined} />
                        )}
                    </TabsContent>
                ))}
            </Tabs>
        </div>
    );
}