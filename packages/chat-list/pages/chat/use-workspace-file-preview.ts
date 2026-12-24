import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { ImperativePanelHandle } from 'react-resizable-panels';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { getProjectFileService } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import {
    OPEN_FILE_PREVIEW_EVENT,
    WIKI_NAVIGATE_EVENT,
    normalizeWikiContentPath,
} from 'chat-list/workspace-preview/workspace-open-target';
import { useFilePreview, type PreviewStoreKind } from './use-file-preview';

export interface UseWorkspaceFilePreviewOptions {
    /** When set (skills workspace), all previews read from ~/.Sally. */
    previewResolveService?: () => SallyFileService;
    /** Chat-home internal preview OR library middle column — never both on one route. */
    /** Wiki / file link events from chat markdown (`openWorkspaceContent`). */
    listenToGlobalPreviewEvents?: boolean;
    listenToOpenFilePreviewEvents?: boolean;
    /** Refresh open preview on `file_watcher_change` (library middle column). */
    listenToFileWatcherEvents?: boolean;
    /** Return true to skip default file-path wiki preview (plugin-owned preview). */
    resolveWikiNavigate?: (fullWikiPath: string) => boolean;
    /** Library shell: chat `openWorkspaceContent` → middle preview (`openProjectFilePreview`). */
    onGlobalOpenFromChat?: (path: string, store?: PreviewStoreKind) => void;
    /** Disable sessionStorage restore while a plugin owns the preview column. */
    restoreSessionPreview?: boolean;
    /** When set, only restore session when persisted store matches (legacy null = project). */
    restoreSessionStore?: PreviewStoreKind;
    isDesktop: boolean;
    /** Non-file preview (e.g. chat-home browser embed) should keep the preview column expanded. */
    extraPreviewActive?: boolean;
    filePreviewPanelRef: RefObject<ImperativePanelHandle | null>;
    chatPanelRef: RefObject<ImperativePanelHandle | null>;
}

export function useWorkspaceFilePreview(options: UseWorkspaceFilePreviewOptions) {
    const {
        previewResolveService,
        listenToGlobalPreviewEvents = true,
        listenToOpenFilePreviewEvents = true,
        resolveWikiNavigate,
        onGlobalOpenFromChat,
        listenToFileWatcherEvents,
        restoreSessionPreview = true,
        restoreSessionStore,
        isDesktop,
        extraPreviewActive = false,
        filePreviewPanelRef,
        chatPanelRef,
    } = options;
    const listenFileWatcher = listenToFileWatcherEvents ?? listenToGlobalPreviewEvents;
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const currentProject = useProjectStore((s) => s.currentProject);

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
        restoreSessionPreview,
        restoreSessionStore,
    });

    useEffect(() => {
        if (!isDesktop) return;
        const panel = filePreviewPanelRef.current;
        const chatPanel = chatPanelRef.current;
        if (panel) {
            if (previewFile || extraPreviewActive) {
                panel.expand();
                if (chatPanel?.isCollapsed()) chatPanel.expand();
            } else {
                panel.collapse();
            }
        }
    }, [isDesktop, previewFile, extraPreviewActive, filePreviewPanelRef, chatPanelRef]);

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
            const fullPath = normalizeWikiContentPath(wikiPath);
            if (resolveWikiNavigate?.(fullPath)) return;
            if (onGlobalOpenFromChat) {
                onGlobalOpenFromChat(fullPath, 'project');
                return;
            }
            void openPreview(fullPath, { store: 'project' });
        };
        const fileHandler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (!detail?.path) return;
            if (onGlobalOpenFromChat) {
                onGlobalOpenFromChat(detail.path, detail.store);
                return;
            }
            void openPreview(detail.path, { store: detail.store });
        };
        window.addEventListener(WIKI_NAVIGATE_EVENT, wikiHandler);
        if (listenToOpenFilePreviewEvents) {
            window.addEventListener(OPEN_FILE_PREVIEW_EVENT, fileHandler);
        }
        return () => {
            window.removeEventListener(WIKI_NAVIGATE_EVENT, wikiHandler);
            if (listenToOpenFilePreviewEvents) {
                window.removeEventListener(OPEN_FILE_PREVIEW_EVENT, fileHandler);
            }
        };
    }, [
        listenToGlobalPreviewEvents,
        listenToOpenFilePreviewEvents,
        openPreview,
        resolveWikiNavigate,
        onGlobalOpenFromChat,
    ]);

    useEffect(() => {
        if (!listenFileWatcher) return;
        const handler = (e: Event) => {
            const changedPath = (e as CustomEvent).detail?.path;
            if (!changedPath || previewFile?.path !== changedPath) return;
            if (shouldIgnorePreviewWatcher(changedPath)) return;
            void openPreview(changedPath);
        };
        window.addEventListener('file_watcher_change', handler);
        return () => window.removeEventListener('file_watcher_change', handler);
    }, [listenFileWatcher, previewFile?.path, openPreview, shouldIgnorePreviewWatcher]);

    return {
        previewFile,
        previewLoadingPath,
        openPreview,
        closePreview,
        savePreviewFile,
        handleClosePreview,
    };
}