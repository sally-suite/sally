/**
 * wiki-graph-preview.tsx — Wiki 知识图谱预览（file-preview 虚拟预览类型）
 *
 * 通过 onPreviewFile('__graph__/knowledge-graph.wikigraph') 触发，
 * 由预览面板（index.desk.tsx / index.enter.tsx / index.tsx）特判后渲染本组件，
 * 不经过 open-file-viewer 的文件渲染管线。
 *
 * 职责：从 useChatState 读取 projectId，调用 wikiGraph 接口拉取
 * 图数据，交给纯展示组件 WikiGraphView 渲染。
 */

import React, { useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { wikiGraph, WikiGraphData } from 'chat-list/service/wiki';
import WikiGraphView from 'chat-list/components/file-list-viewer/wiki-graph-view';

interface IWikiGraphPreviewProps {
    /** 虚拟预览文件（name 以 .wikigraph 结尾），仅用于标识 */
    file: { name?: string; path?: string } | null;
    /** 双击节点时打开对应 Wiki 页面（走 onPreviewFile 链路） */
    onSelectPage?: (pagePath: string) => void;
    /** 关闭预览（desk 侧栏等在组件内 header 展示关闭按钮） */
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
