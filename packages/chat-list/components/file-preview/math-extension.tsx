import { Node, mergeAttributes, nodeInputRule } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import katex from 'katex';
import React, { useMemo, useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import { looksLikeInlineMath, INLINE_DOLLAR_RE } from 'chat-list/utils/inline-math-detect';
import MathEditorDialog from './math-editor-dialog';
import 'katex/dist/katex.min.css';

/** TipTap LaTeX nodes (inline/display); encodeMathToPlaceholders + KaTeX render. */

export type MathSyntax = 'dollar' | 'slash';

const escapeAttr = (s: string): string =>
    String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');


interface MathNodeViewProps {
    node: { attrs: { latex?: string; syntax?: MathSyntax } };
    updateAttributes: (attrs: Record<string, any>) => void;
    selected: boolean;
}

function createMathView(displayMode: boolean) {
    return function MathView({ node, updateAttributes, selected }: MathNodeViewProps) {
        const [editing, setEditing] = useState(false);
        const latex = String(node.attrs.latex || '');

        const html = useMemo(() => {
            try {
                return katex.renderToString(latex, {
                    throwOnError: false,
                    displayMode,
                });
            } catch (e) {
                console.warn('[math-extension] katex render failed:', e);
                return '';
            }
        }, [latex, displayMode]);

        return (
            <NodeViewWrapper
                as={displayMode ? 'div' : 'span'}
                className={cn(
                    'sally-math',
                    displayMode ? 'sally-math-display' : 'sally-math-inline',
                    selected && 'sally-math-selected',
                )}
                data-type={displayMode ? 'math-display' : 'math-inline'}
                title="Double-click to edit formula"
                onDoubleClick={() => {
                    console.log('[MathEditorDialog] dblclick, node latex:', JSON.stringify(node.attrs.latex));
                    setEditing(true);
                }}
            >
                {html ? (
                    <span dangerouslySetInnerHTML={{ __html: html }} />
                ) : (
                    <span className="sally-math-fallback">{latex || '(empty formula)'}</span>
                )}
                {editing && (
                    <MathEditorDialog
                        open
                        initialValue={latex}
                        onConfirm={(next) => {
                            updateAttributes({ latex: next });
                            setEditing(false);
                        }}
                        onCancel={() => setEditing(false)}
                    />
                )}
            </NodeViewWrapper>
        );
    };
}

const mathAttributes = () => ({
    latex: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-latex') || '',
    },
    syntax: {
        default: 'dollar' as MathSyntax,
        parseHTML: (element: HTMLElement) =>
            (element.getAttribute('data-syntax') as MathSyntax | null) || 'dollar',
    },
});

const mathStorage = (wrap: (latex: string, syntax: MathSyntax) => string, closeBlock = false) => ({
    markdown: {
        serialize(state: any, node: any) {
            state.write(wrap(String(node.attrs.latex || ''), node.attrs.syntax || 'dollar'));
            if (closeBlock) state.closeBlock(node);
        },
    },
});

export const MathInline = Node.create({
    name: 'mathInline',
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,

    addAttributes() {
        return mathAttributes();
    },

    parseHTML() {
        return [{ tag: 'span[data-type="math-inline"]' }];
    },

    renderHTML({ node }) {
        return ['span', mergeAttributes({
            'data-type': 'math-inline',
            'data-latex': node.attrs.latex,
            'data-syntax': node.attrs.syntax,
        })];
    },

    renderText({ node }) {
        return node.attrs.syntax === 'slash' ? `\\(${node.attrs.latex}\\)` : `$${node.attrs.latex}$`;
    },

    addNodeView() {
        return ReactNodeViewRenderer(createMathView(false)) as any;
    },

    addStorage() {
        return mathStorage((latex, syntax) => (syntax === 'slash' ? `\\(${latex}\\)` : `$${latex}$`));
    },

    addInputRules() {
        return [
            nodeInputRule({
                find: /(?:^|\s)\$([^$\n]+?)\$$/,
                type: this.type,
                getAttributes: (match) => ({ latex: match[1], syntax: 'dollar' }),
            }),
        ];
    },
});

export const MathDisplay = Node.create({
    name: 'mathDisplay',
    inline: false,
    group: 'block',
    atom: true,
    selectable: true,

    addAttributes() {
        return mathAttributes();
    },

    parseHTML() {
        return [{ tag: 'div[data-type="math-display"]' }];
    },

    renderHTML({ node }) {
        return ['div', mergeAttributes({
            'data-type': 'math-display',
            'data-latex': node.attrs.latex,
            'data-syntax': node.attrs.syntax,
        })];
    },

    renderText({ node }) {
        return node.attrs.syntax === 'slash' ? `\\[${node.attrs.latex}\\]` : `$$${node.attrs.latex}$$`;
    },

    addNodeView() {
        return ReactNodeViewRenderer(createMathView(true)) as any;
    },

    addStorage() {
        return mathStorage((latex, syntax) => (syntax === 'slash' ? `\\[\n${latex}\n\\]` : `$$\n${latex}\n$$`), true);
    },
});


const inlineHtml = (latex: string, syntax: MathSyntax): string =>
    `<span data-type="math-inline" data-latex="${escapeAttr(latex)}" data-syntax="${syntax}"></span>`;

const displayHtml = (latex: string, syntax: MathSyntax): string =>
    `<div data-type="math-display" data-latex="${escapeAttr(latex)}" data-syntax="${syntax}"></div>`;

export function encodeMathToPlaceholders(markdown: string): string {
    if (!markdown || (!markdown.includes('$') && !markdown.includes('\\(') && !markdown.includes('\\['))) {
        return markdown;
    }

    const store: string[] = [];
    const stash = (html: string): string => `\u0000${store.push(html) - 1}\u0000`;
    const restore = (text: string): string =>
        // eslint-disable-next-line no-control-regex
        text.replace(/\u0000(\d+)\u0000/g, (_m, i) => store[Number(i)] ?? '');

    let text = markdown;

    text = text.replace(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g, (m) => stash(m));

    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, latex) => stash(displayHtml(String(latex), 'dollar')));

    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (m, latex) => {
        if (!m.includes('\n')) return m;
        return stash(displayHtml(String(latex), 'slash'));
    });

    text = text.split('\n').map((line) => {
        if (line.includes('\u0000')) return line;
        const wholeLine = line.match(/^(\s*)\\\[(.+?)\\\]\s*$/);
        if (wholeLine) {
            return stash(displayHtml(wholeLine[2], 'slash'));
        }
        line = line.replace(/\\\[(.+?)\\\]/g, (_m, latex) => stash(inlineHtml(String(latex), 'slash')));
        line = line.replace(/\\\((.+?)\\\)/g, (_m, latex) => stash(inlineHtml(String(latex), 'slash')));
        line = line.replace(INLINE_DOLLAR_RE, (m: string, content: string) =>
            looksLikeInlineMath(content) ? stash(inlineHtml(content, 'dollar')) : m);
        return line;
    }).join('\n');

    return restore(text);
}
