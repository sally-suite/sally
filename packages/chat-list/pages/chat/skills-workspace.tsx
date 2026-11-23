import React, { useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import SkillsPanelSidebar from 'chat-list/components/skills-panel/sidebar';
import FilePreview from 'chat-list/components/file-preview';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import useChatState from 'chat-list/hook/useChatState';
import { useFilePreview } from './use-file-preview';

/**
 * SkillsWorkspace — the /skills page.
 *
 * Left: skills file tree + SkillHub. Right: preview of the selected skill file.
 * Reuses SkillsPanelSidebar (formerly the toggleable skills panel) and the shared
 * file-preview hook.
 */
export default function SkillsWorkspace() {
    const navigate = useNavigate();
    const location = useLocation();
    // Close returns to the project home: strip the trailing `/skills` segment
    // (works for both `/skills` and `/p/{ref}/skills`).
    const projectHome = location.pathname.replace(/\/skills$/, '') || '/';
    const { mergeDataContextItems, removeDataContextItemByType } = useChatState();

    const skillFileService = useMemo(() => new SallyFileService('skills'), []);

    const handleFileSelected = useCallback((path: string) => {
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
    }, [removeDataContextItemByType, mergeDataContextItems]);

    const { previewFile, openPreview, closePreview, savePreviewFile } = useFilePreview({
        resolveService: () => skillFileService,
        onFileSelected: handleFileSelected,
    });

    return (
        <div className="h-full w-full flex overflow-hidden">
            <PanelGroup direction="horizontal" className="h-full w-full min-w-0">
                <Panel id="skills" order={1} defaultSize={35} minSize={20} className="min-w-0">
                    <SkillsPanelSidebar
                        onClose={() => navigate(projectHome)}
                        onPreviewFile={openPreview}
                    />
                </Panel>
                <PanelResizeHandle className="w-1.5 bg-transparent hover:bg-primary/40 active:bg-primary transition-colors" />
                <Panel id="skills-preview" order={2} minSize={30} className="min-w-0">
                    {previewFile ? (
                        <FilePreview
                            file={previewFile}
                            onClose={closePreview}
                            onPreviewFile={openPreview}
                            onSaveFile={savePreviewFile}
                        />
                    ) : (
                        <div className="h-full w-full flex items-center justify-center text-sm text-gray-400 dark:text-slate-500">
                            Select a skill file to preview
                        </div>
                    )}
                </Panel>
            </PanelGroup>
        </div>
    );
}
