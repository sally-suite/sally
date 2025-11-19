import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkMath from 'remark-math';
import remarkMathSlash from 'remark-math-slash';

import rehypeMathjax from 'rehype-mathjax';
import remarkMermaid from 'remark-mermaidjs';
import rehypeKatex from 'rehype-katex';
import remarkStringify from 'remark-stringify';
import remarkEchart from './remark-echart';
import remarkSvgInline from './remark-svg';
import remarkGfm from 'remark-gfm';
import { unified } from 'unified';
import { renderEChart } from './chart'
import { visit } from 'unist-util-visit';
import { toHtml } from 'hast-util-to-html';
import type { Plugin } from 'unified';

import { svgAsPng } from './img';
import mermaid from 'mermaid';
import { renderToString } from 'katex';
// import { toPng } from 'html-to-image';
import html2canvas from 'html2canvas';

mermaid.initialize({
    theme: 'neutral',
    startOnLoad: false,
});

// SVG 转 PNG 插件
const svgToImagePlugin: Plugin<[], any> = function () {
    return async function transformer(tree) {
        const promises: Promise<void>[] = [];

        visit(tree, ['element', 'raw'], (node: any) => {

            if (node.tagName === 'svg') {
                promises.push(
                    (async () => {
                        try {
                            // console.log('node', node);
                            // 获取 SVG 字符串
                            const svgString = toHtml(node);
                            // console.log('svgString', svgString);
                            const div = document.createElement('div');
                            div.style.position = 'fixed';
                            div.style.left = '-2000px';
                            div.style.top = '-2000px';
                            div.style.width = '800px';
                            div.innerHTML = svgString;
                            document.body.appendChild(div);
                            const { width, height, data } = await svgAsPng(div.childNodes[0] as SVGElement, 2);
                            // console.log(width, height, data);
                            document.body.removeChild(div);
                            // 修改节点为 img
                            node.tagName = 'img';
                            node.properties = {
                                ...node.properties,
                                src: data,
                                width: `${width / 2}`,
                                height: `${height / 2}`,
                                alt: 'Mermaid diagram'
                            };
                            node.children = [];
                        } catch (error) {
                            console.error('Error converting SVG to PNG:', error);
                        }
                    })()
                );
            } else if (node.type === 'raw' && node.value?.startsWith('<svg')) {
                promises.push(
                    (async () => {
                        try {
                            // console.log('node', node);
                            // 获取 SVG 字符串
                            const svgString = node.value
                            // console.log('svgString', svgString);
                            const div = document.createElement('div');
                            div.style.position = 'fixed';
                            div.style.left = '-2000px';
                            div.style.top = '-2000px';
                            div.style.width = '600px';
                            div.style.height = '400px';
                            div.innerHTML = svgString;
                            document.body.appendChild(div);
                            const { width, height, data } = await svgAsPng(div.childNodes[0] as SVGElement, 2);
                            // console.log(width, height, data);
                            document.body.removeChild(div);
                            // 修改节点为 img
                            node.type = 'element'
                            node.tagName = 'img';
                            node.properties = {
                                ...node.properties,
                                src: data,
                                width: `${width / 2}`,
                                height: `${height / 2}`,
                                alt: 'Svg'
                            };
                            node.children = [];
                        } catch (error) {
                            console.error('Error converting SVG to PNG:', error);
                        }
                    })()
                );
            }
        });

        await Promise.all(promises);
    };
};

// 保留 HTML 插件
const preserveHtmlPlugin: Plugin<[], any> = function () {
    return function transformer(tree) {
        visit(tree, 'raw', (node: any) => {
            node.type = 'html';
        });
    };
};

/**
 * latex -> formula image
 * @param latex 公式内容
 * @param options 配置选项，可选 width/height
 */
export async function latexToImage(latex: string, options?: { width?: number; height?: number }) {
    // 1. KaTeX 渲染公式 HTML
    const html = renderToString(latex, { throwOnError: false, output: 'html' });

    // 2. 创建离屏容器
    const container = document.createElement('div');
    container.innerHTML = html;
    container.style.display = 'inline-block';
    container.style.background = 'transparent';
    container.style.padding = '4px';
    if (options?.width) container.style.width = `${options.width}px`;
    if (options?.height) container.style.height = `${options.height}px`;
    document.body.appendChild(container);

    // 3. 用 html2canvas 渲染成 Canvas，再转 base64
    const canvas = await html2canvas(container, { backgroundColor: null });
    const dataUrl = canvas.toDataURL('image/png');

    // 4. 清理
    document.body.removeChild(container);

    return dataUrl; // 返回 base64 图片
}

function rehypeLatexToImagePlugin() {
    return async (tree: any) => {
        const promises: Promise<void>[] = [];

        visit(tree, 'element', (node) => {
            if (node.tagName === 'math') {
                const latex = node.children[0].value;
                promises.push(
                    latexToImage(latex).then((dataUrl) => {
                        node.tagName = 'img';
                        node.properties = { src: dataUrl, alt: latex };
                        node.children = [];
                    })
                );
            }
        });

        await Promise.all(promises);
    };
}

// 构建处理器
export const buildHtml = async (text: string, isMathjax = false): Promise<string> => {
    if (isMathjax) {
        return await buildHtmlWithMathjax(text);
    }
    return await buildHtmlWithKatex(text);
    // const file = await unified()
    //     .use(remarkParse)
    //     .use(remarkGfm)
    //     .use(remarkMath)
    //     .use(remarkMermaid)
    //     .use(preserveHtmlPlugin)
    //     .use(remarkRehype, {
    //         allowDangerousHtml: true,
    //         allowDangerousCharacters: true
    //     })
    //     .use(rehypeKatex)
    //     .use(svgToImagePlugin)
    //     .use(rehypeStringify, {
    //         allowDangerousHtml: true,
    //         allowDangerousCharacters: true
    //     })
    //     .process(text);

    // return String(file);
};

const buildHtmlWithKatex = async (text: string): Promise<string> => {

    const file = await unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMath)
        .use(remarkMathSlash)
        .use(remarkMermaid)
        .use(remarkEchart, {
            renderEchart: renderEChart,
            inlineImages: true,
            theme: window.echartTheme
        } as any)
        .use(remarkSvgInline, {
            // renderSvg: renderSvg,
            language: 'svg',
            // height: 600,
            // width: 800,
        } as any)
        .use(preserveHtmlPlugin)
        .use(remarkRehype, {
            allowDangerousHtml: true,
            allowDangerousCharacters: true
        } as any)
        .use(rehypeKatex)
        .use(svgToImagePlugin)
        .use(rehypeStringify, {
            allowDangerousHtml: true,
            allowDangerousCharacters: true
        })
        .process(text);

    return String(file);
};

const buildHtmlWithMathjax = async (text: string) => {
    const processor = unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMath)
        .use(remarkMathSlash)
        .use(remarkMermaid)
        .use(remarkEchart, {
            renderEchart: renderEChart,
            inlineImages: true,
            theme: window.echartTheme
        } as any)
        .use(remarkSvgInline, {
            // renderSvg: renderSvg,
            language: 'svg',
            // height: 600,
            // width: 800,
        } as any)
        .use(preserveHtmlPlugin)
        .use(remarkRehype, {
            allowDangerousHtml: true,
        })
        .use(rehypeMathjax)
        // .use(rehypeLatexToImagePlugin)
        .use(svgToImagePlugin)
        .use(rehypeStringify);

    const hastNode = await processor.process(text);
    const html = hastNode.value as string;
    return html;
};


export class StreamingMarkdownProcessor {
    processedParagraphsCount = 0;
    buffer = '';
    paragraphDelimiter = /\n\s*\n/;
    async processStream(chunk: string): Promise<{
        newParagraphs: string[];
        remainingBuffer: string;
    }> {
        this.buffer += chunk;
        const parts = this.buffer.split(this.paragraphDelimiter);

        // 保留最后一个可能不完整的段落
        const remainingBuffer = parts.pop() || '';

        // 只处理新的段落
        const newParagraphs = await Promise.all(
            parts.slice(this.processedParagraphsCount)
        );

        // 更新已处理段落计数
        this.processedParagraphsCount = parts.length;

        // 更新buffer只包含未完成的部分
        this.buffer = remainingBuffer;

        return {
            newParagraphs,
            remainingBuffer
        };
    }

    async finalize(): Promise<string[]> {
        if (!this.buffer) return [];
        const final = this.buffer.trim();
        this.buffer = '';
        this.processedParagraphsCount = 0;
        return [final];
    }
}


export class StreamingMarkdownProcessor2 {
    private processedParagraphsCount = 0;
    private buffer = '';
    private inCodeBlock = false;
    private codeBlockFence = '';

    async processStream(chunk: string): Promise<{
        newParagraphs: string[];
        remainingBuffer: string;
    }> {
        this.buffer += chunk;
        const paragraphs = this.extractCompleteParagraphs();

        // 获取新的段落（从上次处理位置开始）
        const newParagraphs = paragraphs.slice(this.processedParagraphsCount);
        this.processedParagraphsCount = paragraphs.length;

        return {
            newParagraphs,
            remainingBuffer: this.buffer
        };
    }

    private extractCompleteParagraphs(): string[] {
        const lines = this.buffer.split('\n');
        const paragraphs: string[] = [];
        let currentParagraph: string[] = [];
        let i = 0;

        while (i < lines.length) {
            const line = lines[i];
            const trimmedLine = line.trim();

            // 检查代码块状态
            this.updateCodeBlockState(line);

            // 如果在代码块中，直接添加到当前段落
            if (this.inCodeBlock) {
                currentParagraph.push(line);
                i++;
                continue;
            }

            // 空行处理
            if (trimmedLine === '') {
                if (currentParagraph.length > 0) {
                    // 检查下一个非空行，决定是否结束当前段落
                    const nextNonEmptyIndex = this.findNextNonEmptyLine(lines, i);

                    if (nextNonEmptyIndex === -1) {
                        // 没有更多非空行，保留当前段落在buffer中
                        break;
                    }

                    const nextLine = lines[nextNonEmptyIndex].trim();

                    // 如果当前段落是列表，检查下一行是否继续列表
                    if (this.isListParagraph(currentParagraph) && this.isListItem(nextLine)) {
                        // 继续列表，添加空行
                        currentParagraph.push(line);
                    } else {
                        // 结束当前段落
                        paragraphs.push(currentParagraph.join('\n'));
                        currentParagraph = [];
                    }
                } else {
                    // 连续空行，跳过
                }
                i++;
                continue;
            }

            // 非空行处理
            if (currentParagraph.length === 0) {
                // 开始新段落
                currentParagraph.push(line);
            } else {
                // 检查是否应该继续当前段落
                if (this.shouldContinueParagraph(currentParagraph, line)) {
                    currentParagraph.push(line);
                } else {
                    // 结束当前段落，开始新段落
                    paragraphs.push(currentParagraph.join('\n'));
                    currentParagraph = [line];
                }
            }
            i++;
        }

        // 更新buffer为剩余内容
        if (currentParagraph.length > 0) {
            // 如果还有未完成的段落，更新buffer
            const processedLines = paragraphs.reduce((count, p) => count + p.split('\n').length, 0);
            this.buffer = lines.slice(processedLines).join('\n');
        } else {
            // 所有内容都已处理完成
            this.buffer = '';
        }

        return paragraphs;
    }

    private updateCodeBlockState(line: string): void {
        const trimmedLine = line.trim();

        // 检查代码块开始/结束
        if (trimmedLine.startsWith('```') || trimmedLine.startsWith('~~~')) {
            if (!this.inCodeBlock) {
                // 开始代码块
                this.inCodeBlock = true;
                this.codeBlockFence = trimmedLine.substring(0, 3);
            } else if (trimmedLine.startsWith(this.codeBlockFence) && trimmedLine.length >= this.codeBlockFence.length) {
                // 结束代码块
                this.inCodeBlock = false;
                this.codeBlockFence = '';
            }
        }
    }

    private findNextNonEmptyLine(lines: string[], startIndex: number): number {
        for (let i = startIndex + 1; i < lines.length; i++) {
            if (lines[i].trim() !== '') {
                return i;
            }
        }
        return -1;
    }

    private isListParagraph(paragraph: string[]): boolean {
        return paragraph.some(line => this.isListItem(line.trim()));
    }

    private isListItem(line: string): boolean {
        // 无序列表: -, *, +
        if (/^[-*+]\s/.test(line)) return true;

        // 有序列表: 1. 2. 等
        if (/^\d+\.\s/.test(line)) return true;

        // 任务列表: - [ ] 或 - [x]
        if (/^[-*+]\s*\[[ x]\]\s/.test(line)) return true;

        return false;
    }

    private shouldContinueParagraph(currentParagraph: string[], newLine: string): boolean {
        const currentFirstLine = currentParagraph[0].trim();
        const newLineTrimmed = newLine.trim();

        // 代码块中的内容总是继续
        if (this.inCodeBlock) return true;

        // 标题不继续（# 开头）
        if (currentFirstLine.startsWith('#') || newLineTrimmed.startsWith('#')) {
            return false;
        }

        // 分隔线不继续
        if (/^-{3,}$|^\*{3,}$|^_{3,}$/.test(newLineTrimmed)) {
            return false;
        }

        // 引用块处理
        if (currentFirstLine.startsWith('>')) {
            return newLineTrimmed.startsWith('>') || newLineTrimmed === '';
        }
        if (newLineTrimmed.startsWith('>')) {
            return false;
        }

        // 列表处理
        const currentIsListItem = this.isListItem(currentFirstLine);
        const newIsListItem = this.isListItem(newLineTrimmed);

        if (currentIsListItem || newIsListItem) {
            // 如果当前或新行是列表项，都继续
            return true;
        }

        // 缩进内容（列表项的继续内容）
        if (currentIsListItem && newLine.startsWith('  ')) {
            return true;
        }

        // 表格处理
        if (currentFirstLine.includes('|') || newLineTrimmed.includes('|')) {
            return newLineTrimmed.includes('|') || /^[-|:\s]+$/.test(newLineTrimmed);
        }

        // 普通段落：除非遇到特殊标记，否则继续
        return !this.isBlockElement(newLineTrimmed);
    }

    private isBlockElement(line: string): boolean {
        // 检查是否是块级元素的开始
        return (
            line.startsWith('#') ||           // 标题
            line.startsWith('>') ||           // 引用
            this.isListItem(line) ||          // 列表
            line.startsWith('```') ||         // 代码块
            line.startsWith('~~~') ||         // 代码块
            /^-{3,}$|^\*{3,}$|^_{3,}$/.test(line) || // 分隔线
            line.includes('|')                // 表格
        );
    }

    async finalize(): Promise<string[]> {
        if (!this.buffer.trim()) return [];

        // 处理剩余内容
        const final = this.buffer.trim();
        this.buffer = '';
        this.processedParagraphsCount = 0;
        this.inCodeBlock = false;
        this.codeBlockFence = '';

        return [final];
    }

    // 重置处理器状态
    reset(): void {
        this.buffer = '';
        this.processedParagraphsCount = 0;
        this.inCodeBlock = false;
        this.codeBlockFence = '';
    }
}