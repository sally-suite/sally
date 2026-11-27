/**
 * wiki-graph-view.tsx — Wiki 知识图谱视图（纯展示组件）
 *
 * 使用 cytoscape（项目已有依赖）渲染力导向知识图谱：
 * - 节点 = Wiki 页面，按 entities/concepts/synthesis 着色，大小按连接度加权
 * - 边 = [[page name]] 引用关系
 * - hover：高亮邻居与相连边，其余淡出
 * - 单击：固定选中一跳子图；点击空白还原
 * - 双击：onSelectPage 打开对应 Wiki 页面
 *
 * 数据获取由外层负责（file-preview/wiki-graph-preview.tsx），
 * 面板宽度拖拽由预览面板负责；关闭按钮在 header 内（onClose）。
 */

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Box, Lightbulb, Layers, X } from 'lucide-react';
import cytoscape, { Core, ElementDefinition } from 'cytoscape';
import { WikiGraphData, WikiGraphNode } from 'chat-list/service/wiki';

interface IWikiGraphViewProps {
    data: WikiGraphData | null;
    loading: boolean;
    error: string;
    onSelectPage: (pagePath: string) => void;
    onClose?: () => void;
}

const TYPE_COLORS: Record<WikiGraphNode['type'], string> = {
    entities: '#3b82f6',   // blue
    concepts: '#f59e0b',   // amber
    synthesis: '#a855f7',  // purple
    root: '#64748b',       // slate
};

export default function WikiGraphView(props: IWikiGraphViewProps) {
    const { data, loading, error, onSelectPage, onClose } = props;
    const { t } = useTranslation(['wiki', 'base']);
    const containerRef = useRef<HTMLDivElement>(null);
    const cyRef = useRef<Core | null>(null);
    const [hoverInfo, setHoverInfo] = useState<{ title: string; type: string; degree: number } | null>(null);

    useEffect(() => {
        if (!containerRef.current || !data) return;

        const elements: ElementDefinition[] = data.nodes.map((n) => ({
            data: {
                id: n.path,
                label: n.title,
                type: n.type,
                degree: n.degree,
            },
        }));
        for (const e of data.edges) {
            elements.push({ data: { id: `${e.source}->${e.target}`, source: e.source, target: e.target } });
        }

        const cy = buildGraph({
            container: containerRef.current,
            elements,
            onSelectPage,
            onHover: setHoverInfo,
        });
        cyRef.current = cy;

        return () => {
            cy.destroy();
            cyRef.current = null;
        };
    }, [data, onSelectPage]);

    return (
        <div className="flex flex-col h-full w-full bg-white dark:bg-background">
            {/* Header — h-8 (32px)，与附件预览 filumo 工具栏高度对齐 */}
            <div className="flex items-center justify-between h-8 px-3 border-b border-gray-200 dark:border-border shrink-0">
                <span className="text-xs font-semibold text-gray-600 dark:text-muted-foreground truncate min-w-0 flex-1">
                    {t('wiki:graph_title', 'Knowledge Graph')}
                </span>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                        title={t('base:common.close_preview', 'Close preview')}
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>

            {/* Graph body */}
            <div className="flex-1 relative overflow-hidden">
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center z-10">
                        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                    </div>
                )}
                {!loading && error && (
                    <div className="absolute inset-0 flex items-center justify-center text-xs text-red-500 px-6 text-center">
                        {error}
                    </div>
                )}
                {!loading && !error && data && data.nodes.length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-400 dark:text-muted-foreground px-6 text-center">
                        {t('graph_empty', 'No wiki pages yet. Build the wiki first.')}
                    </div>
                )}
                <div ref={containerRef} className="absolute inset-0" />

                {/* Hover tooltip */}
                {hoverInfo && (
                    <div className="absolute top-2 left-2 px-2.5 py-1.5 rounded bg-gray-900/90 dark:bg-secondary/95 text-white text-[11px] shadow-lg pointer-events-none max-w-[220px]">
                        <div className="font-medium truncate">{hoverInfo.title}</div>
                        <div className="text-gray-400 flex items-center gap-1 mt-0.5">
                            {hoverInfo.type === 'entities' && <Box className="h-3 w-3" />}
                            {hoverInfo.type === 'concepts' && <Lightbulb className="h-3 w-3" />}
                            {hoverInfo.type === 'synthesis' && <Layers className="h-3 w-3" />}
                            <span>{hoverInfo.degree} {t('graph_links', 'links')}</span>
                        </div>
                    </div>
                )}
            </div>

            {/* Legend footer */}
            <div className="flex items-center gap-3 px-3 py-1.5 border-t dark:border-border shrink-0 text-[10px] text-gray-400 dark:text-muted-foreground">
                <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ background: TYPE_COLORS.entities }} />
                    {t('index_entities')}
                </span>
                <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ background: TYPE_COLORS.concepts }} />
                    {t('index_concepts')}
                </span>
                <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ background: TYPE_COLORS.synthesis }} />
                    {t('index_synthesis')}
                </span>
                <span className="ml-auto hidden sm:inline">{t('graph_hint', 'Hover to explore · Double-click to open')}</span>
            </div>
        </div>
    );
}

// ─── buildGraph: cytoscape instance factory ─────────────────────

interface BuildGraphOptions {
    container: HTMLElement;
    elements: ElementDefinition[];
    onSelectPage: (pagePath: string) => void;
    onHover: (info: { title: string; type: string; degree: number } | null) => void;
}

function buildGraph({ container, elements, onSelectPage, onHover }: BuildGraphOptions): Core {
    const cy = cytoscape({
        container,
        elements,
        style: [
            {
                selector: 'node',
                style: {
                    'background-color': (ele: any) =>
                        TYPE_COLORS[ele.data('type') as WikiGraphNode['type']] || TYPE_COLORS.root,
                    label: 'data(label)',
                    width: (ele: any) => 14 + Math.min(ele.data('degree'), 12) * 2,
                    height: (ele: any) => 14 + Math.min(ele.data('degree'), 12) * 2,
                    'font-size': 9,
                    color: '#94a3b8',
                    'text-valign': 'bottom',
                    'text-margin-y': 4,
                    'text-max-width': 90,
                    'text-wrap': 'ellipsis',
                    'border-width': 1,
                    'border-color': 'rgba(148,163,184,0.3)',
                    'transition-property': 'width, height, border-width, border-color, opacity',
                    'transition-duration': '150ms',
                },
            } as any,
            {
                selector: 'edge',
                style: {
                    width: 1,
                    'line-color': 'rgba(100,116,139,0.35)',
                    'target-arrow-color': 'rgba(100,116,139,0.35)',
                    'target-arrow-shape': 'vee',
                    'arrow-scale': 0.7,
                    'curve-style': 'bezier',
                    'transition-property': 'line-color, target-arrow-color, width, opacity',
                    'transition-duration': '150ms',
                },
            } as any,
            {
                selector: '.faded',
                style: { opacity: 0.12 },
            } as any,
            {
                selector: 'node.hovered, node.selected',
                style: {
                    'border-width': 3,
                    'border-color': '#38bdf8',
                },
            } as any,
            {
                selector: 'edge.highlighted',
                style: {
                    width: 2,
                    'line-color': '#38bdf8',
                    'target-arrow-color': '#38bdf8',
                },
            } as any,
        ],
        layout: {
            name: 'cose',
            animate: true,
            animationDuration: 600,
            nodeOverlap: 12,
            idealEdgeLength: 80,
            randomize: true,
            padding: 24,
        } as any,
        minZoom: 0.2,
        maxZoom: 2.5,
        wheelSensitivity: 0.25,
    });

    const clearEmphasis = () => {
        cy.elements().removeClass('faded highlighted hovered selected');
        onHover(null);
    };

    cy.on('mouseover', 'node', (evt) => {
        const node = evt.target;
        node.addClass('hovered');
        node.neighborhood().addClass('highlighted');
        cy.elements().not(node.neighborhood().add(node)).addClass('faded');
        onHover({ title: node.data('label'), type: node.data('type'), degree: node.data('degree') });
    });

    cy.on('mouseout', 'node', () => {
        const selected = cy.$('node.selected');
        if (selected.nonempty()) {
            // Restore selection emphasis
            cy.elements().removeClass('faded highlighted hovered');
            selected.addClass('selected');
            selected.neighborhood().addClass('highlighted');
            cy.elements().not(selected.closedNeighborhood()).addClass('faded');
            onHover({ title: selected.data('label'), type: selected.data('type'), degree: selected.data('degree') });
        } else {
            clearEmphasis();
        }
    });

    cy.on('tap', 'node', (evt) => {
        const node = evt.target;
        cy.elements().removeClass('faded highlighted hovered selected');
        node.addClass('selected');
        node.neighborhood().addClass('highlighted');
        cy.elements().not(node.closedNeighborhood()).addClass('faded');
        onHover({ title: node.data('label'), type: node.data('type'), degree: node.data('degree') });
    });

    cy.on('tap', (evt) => {
        if (evt.target === cy) clearEmphasis();
    });

    // Double-click a node to open the page
    let lastTap = { id: '', time: 0 };
    cy.on('tap', 'node', (evt) => {
        const id = evt.target.id();
        const now = Date.now();
        if (lastTap.id === id && now - lastTap.time < 400) {
            lastTap = { id: '', time: 0 };
            onSelectPage(id);
        } else {
            lastTap = { id, time: now };
        }
    });

    return cy;
}
