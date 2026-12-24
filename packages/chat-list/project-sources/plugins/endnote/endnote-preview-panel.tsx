import React from 'react';
import FilePreview from 'chat-list/components/file-preview';
import type { SourcePreviewPanelProps } from 'chat-list/project-sources/types';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';

export default function EndNotePreviewPanel(props: SourcePreviewPanelProps) {
    const { onClose, onOpenProjectFilePreview } = props;
    const { previewFile, savePreviewFile } = useWorkspacePreview();

    if (!previewFile) {
        return (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Loading…
            </div>
        );
    }

    return (
        <FilePreview
            file={previewFile}
            onClose={onClose}
            onPreviewFile={(path) => onOpenProjectFilePreview(path, 'project')}
            onSaveFile={savePreviewFile}
        />
    );
}