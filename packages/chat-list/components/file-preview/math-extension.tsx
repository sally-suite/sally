import { Node, mergeAttributes, nodeInputRule } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import katex from 'katex';
import React, { useMemo, useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import { looksLikeInlineMath, INLINE_DOLLAR_RE } from 'chat-list/utils/inline-math-detect';
import MathEditorDialog from './math-editor-dialog';
import 'katex/dist/katex.min.css';

/**
 * TipTap LaTeX 公式支持（WYSIWYG）：
 *
 * - mathInline：行内公式，对应 `$...$` / `\(...\)`
 * - mathDisplay：块级公式，对应 `$$...$$` / `\[...\]`
 *
 * 解析：加载 Markdown 时用 encodeMathToPlaceholders 把公式定界符转成
 * `<span|div data-type="math-..." data-latex="...">` 占位 HTML（tiptap-markdown
 * 需开启 html:true 才能让占位符进入编辑器），节点的 parseHTML 接住它。
 *
 * 序列化：通过 tiptap-markdown 的 storage.markdown.serialize 自定义规则，
 * 保存时按节点记录的 syntax（dollar / slash）还原原始定界符风格。
 *
 * 渲染：KaTeX（与预览管线一致）；双击公式可编辑 LaTeX 源码。
 */

export type MathSyntax = 'dollar' | 'slash';

/** HTML 属性转义 */
const escapeAttr = (s: string): string =>
    String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// ── React NodeView（双击打开 MathLive 编辑器） ────────────────────────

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
        // TipTap 默认按属性名读取同名 HTML attribute，这里显式指向 data-latex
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

/** 行内公式：$...$ / \(...\) */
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

    // 输入 $x$ 快速创建行内公式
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

/** 块级公式：$$...$$ / \[...\] */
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

// ── 加载期预处理：公式定界符 → 占位 HTML ─────────────────────────────

const inlineHtml = (latex: string, syntax: MathSyntax): string =>
    `<span data-type="math-inline" data-latex="${escapeAttr(latex)}" data-syntax="${syntax}"></span>`;

const displayHtml = (latex: string, syntax: MathSyntax): string =>
    `<div data-type="math-display" data-latex="${escapeAttr(latex)}" data-syntax="${syntax}"></div>`;

/**
 * 把 Markdown 里的 LaTeX 公式定界符转成 TipTap 可解析的占位 HTML。
 * 会先保护围栏代码块（``` / ~~~）和行内代码（`...`）；
 * `$$...$$` 与多行/整行 `\[...\]` 转块级公式，`$...$`（启发式判定，与预览一致）、
 * `\(...\)` 及行中 `\[...\]` 转行内公式。
 */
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

    // 1. 保护围栏代码块
    text = text.replace(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g, (m) => stash(m));

    // 2. 块级公式：$$...$$（单行/多行）
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, latex) => stash(displayHtml(String(latex), 'dollar')));

    // 3. 多行 \[...\] → 块级公式（行中的由第 4 步按行内公式处理）
    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (m, latex) => {
        if (!m.includes('\n')) return m;
        return stash(displayHtml(String(latex), 'slash'));
    });

    // 4. 行内公式（逐行处理，此时块级公式已变成 \u0000n\u0000 占位）
    text = text.split('\n').map((line) => {
        if (line.includes('\u0000')) return line;
        // 4.1 整行 \[...\] → 块级公式
        const wholeLine = line.match(/^(\s*)\\\[(.+?)\\\]\s*$/);
        if (wholeLine) {
            return stash(displayHtml(wholeLine[2], 'slash'));
        }
        // 4.2 行中 \[...\] → 行内公式（与 normalizeMathDelimiters 的降级规则一致）
        line = line.replace(/\\\[(.+?)\\\]/g, (_m, latex) => stash(inlineHtml(String(latex), 'slash')));
        // 4.3 \(...\) → 行内公式
        line = line.replace(/\\\((.+?)\\\)/g, (_m, latex) => stash(inlineHtml(String(latex), 'slash')));
        // 4.4 $...$ → 行内公式（复用项目的启发式判定，货币等不误判）
        line = line.replace(INLINE_DOLLAR_RE, (m: string, content: string) =>
            looksLikeInlineMath(content) ? stash(inlineHtml(content, 'dollar')) : m);
        return line;
    }).join('\n');

    // 5. 还原所有占位
    return restore(text);
}
