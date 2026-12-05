import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { cn } from 'chat-list/lib/utils';
import FencedSourceEditorDialog from './fenced-source-editor-dialog';
import { useFencedBlockEditor } from './use-fenced-block-editor';
import { fenceDiagramParseRule, fenceDiagramRenderAttrs } from './fence-attr';

function normalizeSvgSource(raw: string): string {
    const code = raw.trim();
    if (!code) return '';
    if (code.startsWith('<svg')) return code;
    if (code.includes('<svg')) {
        const start = code.indexOf('<svg');
        const end = code.lastIndexOf('</svg>');
        if (end >= start) return code.slice(start, end + 6);
    }
    return code;
}

function SvgDiagramView({
    node,
    updateAttributes,
    selected,
}: {
    node: { attrs: { source?: string } };
    updateAttributes: (attrs: Record<string, string>) => void;
    selected: boolean;
}) {
    const source = String(node.attrs.source || '');
    const { editing, closeEditor, openEditor } = useFencedBlockEditor();

    const svgHtml = useMemo(() => normalizeSvgSource(source), [source]);
    const validSvg = svgHtml.startsWith('<svg');

    return (
        <NodeViewWrapper
            as="div"
            className={cn('sally-rich-fence sally-svg', selected && 'sally-rich-fence-selected')}
            data-type="svg-diagram"
            title="Click to edit SVG"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openEditor();
            }}
        >
            {validSvg ? (
                <div
                    className="sally-svg-canvas overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: svgHtml }}
                />
            ) : (
                <div className="sally-rich-fence-placeholder">
                    {source.trim() ? 'Invalid SVG — click to edit' : 'Empty SVG — click to edit'}
                </div>
            )}
            {editing && typeof document !== 'undefined'
                ? createPortal(
                    <FencedSourceEditorDialog
                        open
                        title="Edit SVG"
                        placeholder="<svg xmlns=... viewBox=...>...</svg>"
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

export const SvgDiagram = Node.create({
    name: 'svgDiagram',
    group: 'block',
    atom: true,
    selectable: true,

    addAttributes() {
        return {
            source: { default: '' },
        };
    },

    parseHTML() {
        return [fenceDiagramParseRule('svg-diagram')];
    },

    renderHTML({ node }) {
        return ['div', mergeAttributes(fenceDiagramRenderAttrs('svg-diagram', String(node.attrs.source || '')))];
    },

    renderText({ node }) {
        return `\`\`\`svg\n${node.attrs.source}\n\`\`\``;
    },

    addNodeView() {
        return ReactNodeViewRenderer(SvgDiagramView) as any;
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: any) {
                    const src = String(node.attrs.source || '');
                    state.write('```svg\n');
                    state.write(src);
                    if (src && !src.endsWith('\n')) state.write('\n');
                    state.write('```');
                    state.closeBlock(node);
                },
            },
        };
    },
});
