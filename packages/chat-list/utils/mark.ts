import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkMath from 'remark-math'
import rehypeMathjax from 'rehype-mathjax'
import remarkMermaid from 'remark-mermaidjs'

import remarkGfm from 'remark-gfm';
import { unified } from 'unified';


export const buildHtml = async (text: string) => {
    const processor = unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMath)
        .use(remarkMermaid)
        .use(remarkRehype, {
            allowDangerousHtml: true,
        })
        .use(rehypeMathjax)
        // .use(svgToImagePlugin)
        .use(rehypeStringify);

    const hastNode = await processor.process(text);
    const html = hastNode.value as string;
    return html;
}