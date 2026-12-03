import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import type { ECharts } from 'echarts';
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from 'chat-list/lib/utils';
import { parseChartOption } from 'chat-list/utils/remark-echart';
import FencedSourceEditorDialog from './fenced-source-editor-dialog';
import { useFencedBlockEditor } from './use-fenced-block-editor';
import { fenceDiagramParseRule, fenceDiagramRenderAttrs } from './fence-attr';

type EchartsModule = typeof import('echarts');

let echartsLoad: Promise<EchartsModule> | null = null;

function loadEcharts(): Promise<EchartsModule> {
    echartsLoad ??= import('echarts');
    return echartsLoad;
}

function chartHeight(config: Record<string, unknown> | null): number {
    const h = Number(config?.height);
    return Number.isFinite(h) && h > 0 ? h : 400;
}

function EchartDiagramView({
    node,
    updateAttributes,
    selected,
}: {
    node: { attrs: { source?: string; fenceLang?: string } };
    updateAttributes: (attrs: Record<string, string>) => void;
    selected: boolean;
}) {
    const source = String(node.attrs.source || '');
    const { editing, closeEditor, openEditor } = useFencedBlockEditor();
    const hostRef = useRef<HTMLDivElement | null>(null);
    const chartRef = useRef<ECharts | null>(null);

    const config = parseChartOption(source);
    const error = source.trim() && !config ? 'Unable to parse chart config' : null;
    const chartHeightPx = chartHeight(config as Record<string, unknown> | null);

    useEffect(() => {
        const host = hostRef.current;
        const parsed = parseChartOption(source);
        if (!host || !parsed) {
            chartRef.current?.dispose();
            chartRef.current = null;
            return;
        }
        let cancelled = false;
        void loadEcharts().then((echarts) => {
            if (cancelled || !hostRef.current) return;
            if (!chartRef.current) {
                chartRef.current = echarts.init(hostRef.current);
            }
            chartRef.current.setOption({ ...parsed, title: null }, { notMerge: true });
        });
        const onResize = () => chartRef.current?.resize();
        window.addEventListener('resize', onResize);
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
        ro?.observe(host);
        return () => {
            cancelled = true;
            window.removeEventListener('resize', onResize);
            ro?.disconnect();
            chartRef.current?.dispose();
            chartRef.current = null;
        };
    }, [source]);

    return (
        <NodeViewWrapper
            as="div"
            className={cn('sally-rich-fence sally-echart', selected && 'sally-rich-fence-selected')}
            data-type="echart-diagram"
            title="Click to edit chart"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openEditor();
            }}
        >
            {config ? (
                <div
                    ref={hostRef}
                    className="sally-echart-canvas w-full"
                    style={{ height: chartHeightPx }}
                />
            ) : (
                <div className="sally-rich-fence-placeholder">
                    {error || (source.trim() ? 'Rendering…' : 'Empty chart — click to edit')}
                </div>
            )}
            {editing && typeof document !== 'undefined'
                ? createPortal(
                    <FencedSourceEditorDialog
                        open
                        title="Edit ECharts"
                        placeholder={'function main() {\n  return {\n    xAxis: { type: "category", data: ["A", "B"] },\n    yAxis: { type: "value" },\n    series: [{ type: "bar", data: [1, 2] }]\n  };\n}'}
                        initialValue={source}
                        onConfirm={(next) => {
                            updateAttributes({ source: next });
                            closeEditor();
                        }}
                        onCancel={closeEditor}
                    />,
                    document.body,
                )
                : null}
        </NodeViewWrapper>
    );
}

export const EchartDiagram = Node.create({
    name: 'echartDiagram',
    group: 'block',
    atom: true,
    selectable: true,

    addAttributes() {
        return {
            source: { default: '' },
            fenceLang: { default: 'echart' },
        };
    },

    parseHTML() {
        return [
            fenceDiagramParseRule('echart-diagram', (el) => ({
                fenceLang: el.getAttribute('data-fence-lang') || 'echart',
            })),
        ];
    },

    renderHTML({ node }) {
        return ['div', mergeAttributes(
            fenceDiagramRenderAttrs('echart-diagram', String(node.attrs.source || ''), {
                'data-fence-lang': String(node.attrs.fenceLang || 'echart'),
            }),
        )];
    },

    renderText({ node }) {
        const lang = node.attrs.fenceLang || 'echart';
        return `\`\`\`${lang}\n${node.attrs.source}\n\`\`\``;
    },

    addNodeView() {
        return ReactNodeViewRenderer(EchartDiagramView) as any;
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: any) {
                    const src = String(node.attrs.source || '');
                    const lang = String(node.attrs.fenceLang || 'echart');
                    state.write(`\`\`\`${lang}\n`);
                    state.write(src);
                    if (src && !src.endsWith('\n')) state.write('\n');
                    state.write('```');
                    state.closeBlock(node);
                },
            },
        };
    },
});
