import React, { useCallback, useRef } from 'react';
import FilePreview from 'chat-list/components/file-preview';
import WikiGraphPreview from 'chat-list/components/file-preview/wiki-graph-preview';
import type { SourcePreviewPanelProps, WikiPreviewPayload } from 'chat-list/project-sources/types';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';
import { buildWikiGraphPreviewHandle, buildWikiPagePreviewHandle } from './wiki-preview-handles';

function WikiGraphPreviewPane(props: Pick<SourcePreviewPanelProps, 'onClose' | 'onOpenProjectFilePreview' | 'replacePreview' | 'instance'>) {
    const { instance, onClose, onOpenProjectFilePreview, replacePreview } = props;
    const replacePreviewRef = useRef(replacePreview);
    const onOpenProjectFilePreviewRef = useRef(onOpenProjectFilePreview);
    replacePreviewRef.current = replacePreview;
    onOpenProjectFilePreviewRef.current = onOpenProjectFilePreview;

    const onSelectPage = useCallback((path: string) => {
        const normalized = path.split('?')[0];
        if (normalized.includes('.wikigraph') || normalized.startsWith('__graph__')) {
            replacePreviewRef.current(buildWikiGraphPreviewHandle(instance.id).handle);
            return;
        }
        if (normalized.startsWith('wiki/') || normalized.endsWith('.md')) {
            replacePreviewRef.current(buildWikiPagePreviewHandle(instance.id, normalized).handle);
            return;
        }
        onOpenProjectFilePreviewRef.current(normalized, 'project');
    }, [instance.id]);

    return (
        <WikiGraphPreview
            file={{ name: 'knowledge-graph.wikigraph' }}
            onSelectPage={onSelectPage}
            onClose={onClose}
        />
    );
}

function WikiPagePreviewPane(props: Pick<SourcePreviewPanelProps, 'onClose' | 'onOpenProjectFilePreview' | 'replacePreview' | 'instance'>) {
    const { instance, onClose, onOpenProjectFilePreview, replacePreview } = props;
    const { previewFile, savePreviewFile } = useWorkspacePreview();

    const replacePreviewRef = useRef(replacePreview);
    const onOpenProjectFilePreviewRef = useRef(onOpenProjectFilePreview);
    replacePreviewRef.current = replacePreview;
    onOpenProjectFilePreviewRef.current = onOpenProjectFilePreview;

    const onPreviewFile = useCallback((path: string) => {
        const normalized = path.split('?')[0];
        if (normalized.includes('.wikigraph') || normalized.startsWith('__graph__')) {
            replacePreviewRef.current(buildWikiGraphPreviewHandle(instance.id).handle);
            return;
        }
        if (normalized.startsWith('wiki/') || normalized.endsWith('.md')) {
            replacePreviewRef.current(buildWikiPagePreviewHandle(instance.id, normalized).handle);
            return;
        }
        onOpenProjectFilePreviewRef.current(normalized, 'project');
    }, [instance.id]);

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
            onPreviewFile={onPreviewFile}
            onSaveFile={savePreviewFile}
        />
    );
}

export default function WikiPreviewPanel(props: SourcePreviewPanelProps) {
    const payload = props.handle.payload as WikiPreviewPayload;
    if (payload.kind === 'wiki-graph') {
        return <WikiGraphPreviewPane {...props} />;
    }
    return <WikiPagePreviewPane {...props} />;
}