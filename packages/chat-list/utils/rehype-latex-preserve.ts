import { toText } from 'hast-util-to-text';
import { visit } from 'unist-util-visit';
import type { Plugin } from 'unified';

/**
 * rehype 插件：保留 LaTeX 公式的原始字符串，而非渲染成 MathML/KaTeX。
 *
 * 对标 rehype-latex-to-mathml / rehype-katex：识别 remark-math / remark-math-slash
 * 生成的 `.math-display` / `.math-inline` 元素，把其中的 LaTeX 提取出来，
 * 替换为自定义元素：
 *   - 行内公式 => <math-inline data-latex="..."></math-inline>
 *   - 块级公式 => <math-display data-latex="..."></math-display>
 *
 * 这样下游（如 ONLYOFFICE 插件侧的 html -> ops 转换）可以拿到 LaTeX 原文，
 * 通过 doc.AddMathEquation(latex, "latex") 重建公式，而不依赖 paste-html 对 MathML 的支持。
 */

const rehypeLatexPreserve: Plugin<[], any> = function () {
    return function transformer(tree: any) {
        visit(tree, 'element', (node: any, index: number | null, parent: any) => {
            if (!parent || index === null || index === undefined) return;

            const className = node.properties?.className;
            const classes = Array.isArray(className) ? className : [];
            const isDisplay = classes.includes('math-display');
            const isInline = classes.includes('math-inline');
            if (!isDisplay && !isInline) return;

            const latex = toText(node, { whitespace: 'pre' });
            if (!latex) return;

            const tagName = isDisplay ? 'math-display' : 'math-inline';

            parent.children.splice(index, 1, {
                type: 'element',
                tagName,
                properties: {
                    // 序列化时 hast 会输出为 data-latex 属性
                    dataLatex: latex,
                },
                children: [],
            });
        });
    };
};

export default rehypeLatexPreserve;
