import { toText } from 'hast-util-to-text';
import temml from 'temml';
import { visit } from 'unist-util-visit';
import type { Plugin } from 'unified';
import type { Root } from 'hast';

/**
 * MathML 的承载方式：
 * - 'raw'（默认）：以 raw 节点直接插入 <math>…</math>，供浏览器/MathJax 直接渲染；
 * - 'attribute'：转成自定义元素 <math-inline|math-display data-latex data-mathml>，
 *   与 ONLYOFFICE 侧 rehype-latex-preserve 同一套节点词汇，额外用 data-mathml
 *   携带 MathML 字符串，供 Word/OOXML 链路做 MathML → OMML（XSLT）转换。
 *   块级公式额外包一层 <p class="math-para">，保证 HTML/OOXML 两侧都是段落结构。
 */
export type MathmlCarrier = 'raw' | 'attribute';

export interface RehypeLatexToMathmlOptions {
    carrier?: MathmlCarrier;
}

/**
 * rehype 插件：将 LaTeX 公式（math-display / math-inline）转换为 MathML。
 *
 * 对标 rehype-katex：识别 remark-math / remark-math-slash 生成的
 * `.math-display` / `.math-inline` 元素，用 temml 渲染为 MathML，
 * 默认以 raw 节点直接插入 HTML，不包裹任何 katex 外层标签。
 *
 * 注意：annotate 必须为 false —— mathml2omml.xsl 不支持 <semantics>/<annotation>。
 */
const rehypeLatexToMathml: Plugin<[RehypeLatexToMathmlOptions?], any> = function (options = {}) {
    const asAttribute = options.carrier === 'attribute';

    return function transformer(tree: any) {
        visit(tree, 'element', (node: any, index: number | null, parent: any) => {
            if (!parent || index === null || index === undefined) return;

            const className = node.properties?.className;
            const classes = Array.isArray(className) ? className : [];
            const isDisplay = classes.includes('math-display');
            const isInline = classes.includes('math-inline');
            if (!isDisplay && !isInline) return;

            const rawLatex = toText(node, { whitespace: 'pre' });
            // attribute 承载去掉首尾空白（对齐旧 latexToOoxml(latex.trim())）；
            // raw 承载保持原有行为不变
            const latex = asAttribute ? rawLatex.trim() : rawLatex;
            if (asAttribute && !latex) return;

            let mathml = '';
            try {
                mathml = temml.renderToString(latex, {
                    displayMode: isDisplay,
                    throwOnError: false,
                    xml: true,
                    annotate: false,
                });
            } catch (error) {
                console.error('[rehype-latex-to-mathml] render error:', error);
                return;
            }

            if (!asAttribute) {
                // 直接以 raw 节点插入 MathML，不包裹任何额外标签
                parent.children.splice(index, 1, {
                    type: 'raw',
                    value: mathml,
                });
                return;
            }

            // 自定义元素承载：LaTeX 原文 + MathML 字符串分别放属性，
            // children 保留 LaTeX 文本，供下游剥标签取纯文本时兜底。
            // 注意：throwOnError:false 时 temml 对非法 LaTeX 返回 <span class="temml-error">，
            // 并非 MathML —— 此时只带 data-latex，下游直接降级为文本，不做 XSLT 转换。
            const isMathml = mathml.startsWith('<math');
            const mathNode = {
                type: 'element',
                tagName: isDisplay ? 'math-display' : 'math-inline',
                properties: isMathml
                    ? { dataLatex: latex, dataMathml: mathml }
                    : { dataLatex: latex },
                children: [{ type: 'text', value: latex }],
            };

            parent.children.splice(index, 1, isDisplay
                ? {
                    type: 'element',
                    tagName: 'p',
                    properties: { className: ['math-para'] },
                    children: [mathNode],
                }
                : mathNode);
        });
    };
};

export default rehypeLatexToMathml;