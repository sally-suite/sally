/** Virtual .wikigraph preview; loads graph via wikiGraph API. */

import React, { useCallback, useEffect, useState } from 'react';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { wikiGraph, WikiGraphData } from 'chat-list/service/wiki';
import WikiGraphView from 'chat-list/components/file-list-viewer/wiki-graph-view';

interface IWikiGraphPreviewProps {
    file: { name?: string; path?: string } | null;
    onSelectPage?: (pagePath: string) => void;
    onClose?: () => void;
}

export default function WikiGraphPreview(props: IWikiGraphPreviewProps) {
    const { onSelectPage, onClose } = props;
    const currentProject = useProjectStore((s) => s.currentProject);
    const projectId = currentProject?.id ?? 0;
    // Same project id can exist on different enterprise sources — refetch the
    // graph when the owning source changes, not only the id.
    const projectSourceId = currentProject?.sourceId;

    const [data, setData] = useState<WikiGraphData | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        setData(null);
        setError('');
        setLoading(true);
        wikiGraph(projectId)
            .then((res) => {
                if (!cancelled) setData(res);
            })
            .catch((err: any) => {
                if (!cancelled) setError(err?.message || 'Failed to load graph');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [projectId, projectSourceId]);

    // Graph node paths are wiki-root-relative (entities/x.md); the file preview
    // expects project-root paths, so prefix them like wiki-tab's handleSelectPage.
    const handleSelectPage = useCallback((pagePath: string) => {
        const full = pagePath.startsWith('wiki/') ? pagePath : `wiki/${pagePath}`;
        onSelectPage?.(full);
    }, [onSelectPage]);

    return (
        <WikiGraphView
            data={data}
            loading={loading}
            error={error}
            onSelectPage={handleSelectPage}
            onClose={onClose}
        />
    );
}
