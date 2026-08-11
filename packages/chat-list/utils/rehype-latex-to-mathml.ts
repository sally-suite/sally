import { toText } from 'hast-util-to-text';
import temml from 'temml';
import { visit } from 'unist-util-visit';
import type { Plugin } from 'unified';
import type { Root } from 'hast';

/**
 * rehype 插件：将 LaTeX 公式（math-display / math-inline）直接转换为 MathML 节点。
 *
 * 对标 rehype-katex：识别 remark-math / remark-math-slash 生成的
 * `.math-display` / `.math-inline` 元素，用 temml 渲染为 MathML，
 * 并以 raw 节点直接插入 HTML，不包裹任何 katex 外层标签。
 */
const rehypeLatexToMathml: Plugin<[], any> = function () {
    return function transformer(tree: any) {
        visit(tree, 'element', (node: any, index: number | null, parent: any) => {
            if (!parent || index === null || index === undefined) return;

            const className = node.properties?.className;
            const classes = Array.isArray(className) ? className : [];
            const isDisplay = classes.includes('math-display');
            const isInline = classes.includes('math-inline');
            if (!isDisplay && !isInline) return;

            const latex = toText(node, { whitespace: 'pre' });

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

            // 直接以 raw 节点插入 MathML，不包裹任何额外标签
            parent.children.splice(index, 1, {
                type: 'raw',
                value: mathml,
            });
        });
    };
};

export default rehypeLatexToMathml;