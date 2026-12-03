/** Virtual .wikigraph preview; loads graph via wikiGraph API. */

import React, { useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { wikiGraph, WikiGraphData } from 'chat-list/service/wiki';
import WikiGraphView from 'chat-list/components/file-list-viewer/wiki-graph-view';

interface IWikiGraphPreviewProps {
    file: { name?: string; path?: string } | null;
    onSelectPage?: (pagePath: string) => void;
    onClose?: () => void;
}

export default function WikiGraphPreview(props: IWikiGraphPreviewProps) {
    const { onSelectPage, onClose } = props;
    const { currentProject } = useChatState();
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

    return (
        <WikiGraphView
            data={data}
            loading={loading}
            error={error}
            onSelectPage={onSelectPage || (() => { })}
            onClose={onClose}
        />
    );
}
