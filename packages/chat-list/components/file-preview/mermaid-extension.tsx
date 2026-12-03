import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import mermaid from 'mermaid';
import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from 'chat-list/lib/utils';
import FencedSourceEditorDialog from './fenced-source-editor-dialog';
import { useFencedBlockEditor } from './use-fenced-block-editor';
import { fenceDiagramParseRule, fenceDiagramRenderAttrs } from './fence-attr';

mermaid.initialize({
    theme: 'neutral',
    startOnLoad: false,
    flowchart: { htmlLabels: true },
});

let mermaidRenderCounter = 0;

function adjustMermaidSvg(raw: string): string {
    if (!raw || typeof window === 'undefined') return raw;
    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(raw, 'text/html');
        const svgEl = doc.querySelector('svg');
        if (!svgEl) return raw;
        svgEl.removeAttribute('width');
        svgEl.removeAttribute('height');
        const desiredWidth = Math.max(480, Math.min(900, Math.round(window.innerWidth * 0.72)));
        svgEl.setAttribute('style', `width:100%;max-width:${desiredWidth}px;display:block;margin:0 auto;`);
        svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        return new XMLSerializer().serializeToString(svgEl);
    } catch {
        return raw;
    }
}

function MermaidDiagramView({
    node,
    updateAttributes,
    selected,
}: {
    node: { attrs: { source?: string } };
    updateAttributes: (attrs: Record<string, string>) => void;
    selected: boolean;
}) {
    const source = String(node.attrs.source || '');
    const [svgHtml, setSvgHtml] = useState('');
    const [renderError, setRenderError] = useState<string | null>(null);
    const { editing, closeEditor, openEditor } = useFencedBlockEditor();
    const renderId = useId().replace(/:/g, '');
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!source.trim()) {
            setSvgHtml('');
            setRenderError(null);
            return;
        }
        let cancelled = false;
        const id = `sally-md-mermaid-${renderId}-${mermaidRenderCounter++}`;
        (async () => {
            try {
                const { svg } = await mermaid.render(id, source);
                if (cancelled || !mountedRef.current) return;
                setSvgHtml(adjustMermaidSvg(svg));
                setRenderError(null);
            } catch (err) {
                if (cancelled || !mountedRef.current) return;
                setSvgHtml('');
                setRenderError(String((err as Error)?.message || err));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [source, renderId]);

    return (
        <NodeViewWrapper
            as="div"
            className={cn(
                'sally-mermaid',
                selected && 'sally-mermaid-selected',
            )}
            data-type="mermaid-diagram"
            title="Click to edit diagram"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openEditor();
            }}
        >
            {svgHtml ? (
                <div
                    className="sally-mermaid-svg"
                    dangerouslySetInnerHTML={{ __html: svgHtml }}
                />
            ) : (
                <div className="sally-mermaid-placeholder">
                    {renderError
                        ? `Mermaid error: ${renderError}`
                        : source.trim()
                            ? 'Rendering…'
                            : 'Empty diagram — click to edit'}
                </div>
            )}
            {editing && typeof document !== 'undefined'
                ? createPortal(
                    <FencedSourceEditorDialog
                        open
                        title="Edit Mermaid diagram"
                        placeholder={'flowchart TD\n  A[Start] --> B[End]'}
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

export const MermaidDiagram = Node.create({
    name: 'mermaidDiagram',
    group: 'block',
    atom: true,
    selectable: true,

    addAttributes() {
        return {
            source: { default: '' },
        };
    },

    parseHTML() {
        return [fenceDiagramParseRule('mermaid-diagram')];
    },

    renderHTML({ node }) {
        return ['div', mergeAttributes(fenceDiagramRenderAttrs('mermaid-diagram', String(node.attrs.source || '')))];
    },

    renderText({ node }) {
        return `\`\`\`mermaid\n${node.attrs.source}\n\`\`\``;
    },

    addNodeView() {
        return ReactNodeViewRenderer(MermaidDiagramView) as any;
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: any) {
                    const src = String(node.attrs.source || '');
                    state.write('```mermaid\n');
                    state.write(src);
                    if (src && !src.endsWith('\n')) state.write('\n');
                    state.write('```');
                    state.closeBlock(node);
                },
            },
        };
    },
});

export { encodeMermaidToPlaceholders } from './rich-fence-encode';
