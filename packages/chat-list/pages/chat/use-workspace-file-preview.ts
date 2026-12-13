import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { ImperativePanelHandle } from 'react-resizable-panels';
import useChatState from 'chat-list/hook/useChatState';
import { getProjectFileService } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import { useFilePreview, type PreviewStoreKind } from './use-file-preview';

export interface UseWorkspaceFilePreviewOptions {
    /** When set (skills workspace), all previews read from ~/.Sally. */
    previewResolveService?: () => SallyFileService;
    /** Subscribe to global preview events (library routes); chat home keeps its own listener when internal. */
    listenToGlobalPreviewEvents?: boolean;
    isDesktop: boolean;
    filePreviewPanelRef: RefObject<ImperativePanelHandle | null>;
    chatPanelRef: RefObject<ImperativePanelHandle | null>;
}

export function useWorkspaceFilePreview(options: UseWorkspaceFilePreviewOptions) {
    const {
        previewResolveService,
        listenToGlobalPreviewEvents = true,
        isDesktop,
        filePreviewPanelRef,
        chatPanelRef,
    } = options;
    const { mergeDataContextItems, removeDataContextItemByType, currentProject } = useChatState();

    const skillsFileServiceRef = useRef<SallyFileService | null>(null);
    const resolvePreviewService = useCallback(async (path: string, store?: PreviewStoreKind) => {
        if (previewResolveService) return previewResolveService();
        if (store === 'skills') {
            if (!skillsFileServiceRef.current) {
                skillsFileServiceRef.current = new SallyFileService('skills');
            }
            return skillsFileServiceRef.current;
        }
        const service = getProjectFileService();
        if (store === 'project') return service;
        const normalized = path.replace(/^\/+/, '');
        if (normalized.startsWith('skills/') && currentProject?.backend !== 'desktop') {
            try {
                if (await service.exists(path)) return service;
            } catch {
                return service;
            }
            if (!skillsFileServiceRef.current) {
                skillsFileServiceRef.current = new SallyFileService('skills');
            }
            return skillsFileServiceRef.current;
        }
        return service;
    }, [previewResolveService, currentProject?.backend]);

    const handleFileSelected = useCallback((path: string) => {
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
    }, [removeDataContextItemByType, mergeDataContextItems]);

    const {
        previewFile,
        previewLoadingPath,
        openPreview,
        closePreview,
        savePreviewFile,
        shouldIgnorePreviewWatcher,
    } = useFilePreview({
        resolveService: resolvePreviewService,
        resolveProject: () => currentProject,
        onFileSelected: handleFileSelected,
    });

    useEffect(() => {
        if (!isDesktop) return;
        const panel = filePreviewPanelRef.current;
        if (panel) {
            if (previewFile) panel.expand();
            else panel.collapse();
        }
    }, [isDesktop, previewFile, filePreviewPanelRef]);

    const handleClosePreview = useCallback(() => {
        closePreview();
        const panel = chatPanelRef.current;
        if (panel?.isCollapsed()) panel.expand();
    }, [closePreview, chatPanelRef]);

    useEffect(() => {
        if (!listenToGlobalPreviewEvents) return;
        const wikiHandler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            const wikiPath = detail?.path;
            if (!wikiPath) return;
            const fullPath = 'wiki/' + (wikiPath.endsWith('.md') ? wikiPath : wikiPath + '.md');
            void openPreview(fullPath, { store: 'project' });
        };
        const fileHandler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail?.path) void openPreview(detail.path, { store: detail.store });
        };
        window.addEventListener('wiki_navigate', wikiHandler);
        window.addEventListener('open_file_preview', fileHandler);
        return () => {
            window.removeEventListener('wiki_navigate', wikiHandler);
            window.removeEventListener('open_file_preview', fileHandler);
        };
    }, [listenToGlobalPreviewEvents, openPreview]);

    useEffect(() => {
        if (!listenToGlobalPreviewEvents) return;
        const handler = (e: Event) => {
            const changedPath = (e as CustomEvent).detail?.path;
            if (!changedPath || previewFile?.path !== changedPath) return;
            if (shouldIgnorePreviewWatcher(changedPath)) return;
            void openPreview(changedPath);
        };
        window.addEventListener('file_watcher_change', handler);
        return () => window.removeEventListener('file_watcher_change', handler);
    }, [listenToGlobalPreviewEvents, previewFile?.path, openPreview, shouldIgnorePreviewWatcher]);

    return {
        previewFile,
        previewLoadingPath,
        openPreview,
        closePreview,
        savePreviewFile,
        handleClosePreview,
    };
}