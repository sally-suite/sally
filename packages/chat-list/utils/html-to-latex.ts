/* eslint-disable no-case-declarations */
// HTML转Markdown转换器，使用 ES模块 和 TypeScript
// 需要安装: npm install mathml-to-latex @xmldom/xmldom
// 需要类型定义: npm install @types/node

import { DOMParser } from '@xmldom/xmldom';
import { MathMLToLaTeX } from 'mathml-to-latex';

interface ErrorHandler {
    warning?: (msg: string) => void;
    error?: (msg: string) => void;
    fatalError?: (error: Error) => void;
}

interface DOMParserOptions {
    errorHandler?: ErrorHandler;
}

export class HtmlToMarkdownConverter {
    private parser: DOMParser;

    constructor() {
        this.parser = new DOMParser({
            errorHandler: {
                // eslint-disable-next-line @typescript-eslint/no-empty-function
                warning: () => { }, // 忽略警告
                // eslint-disable-next-line @typescript-eslint/no-empty-function
                error: () => { },   // 忽略错误
                fatalError: (error: Error) => console.error('XML解析致命错误:', error)
            }
        } as DOMParserOptions);
    }

    /**
     * 将HTML转换为Markdown
     * @param html - 输入的HTML字符串
     * @returns 转换后的Markdown字符串
     */
    convert(html: string): string {
        // 预处理HTML，确保它是有效的XML
        const processedHtml = this.preprocessHtml(html);

        try {
            const doc = this.parser.parseFromString(processedHtml, 'text/html');
            const body = doc.getElementsByTagName('body')[0] || doc.documentElement;

            return this.processNode(body).trim();
        } catch (error) {
            console.error('HTML解析失败:', error);
            return html; // 解析失败时返回原HTML
        }
    }

    /**
     * 预处理HTML，确保可以被XML解析器正确解析
     * @param html - 原始HTML
     * @returns 预处理后的HTML
     */
    private preprocessHtml(html: string): string {
        // 如果不是完整的HTML文档，包装在body标签中
        if (!html.includes('<html') && !html.includes('<body')) {
            html = `<body>${html}</body>`;
        }

        // 处理自闭合标签
        html = html.replace(/<(br|hr|img|input|meta|link)([^>]*?)(?:\s*\/)?>(?!<\/\1>)/gi, '<$1$2 />');

        // 处理HTML实体
        html = html.replace(/&nbsp;/g, ' ');
        html = html.replace(/&amp;/g, '&');
        html = html.replace(/&lt;/g, '<');
        html = html.replace(/&gt;/g, '>');
        html = html.replace(/&quot;/g, '"');

        return html;
    }

    /**
     * 递归处理DOM节点
     * @param node - DOM节点
     * @returns 转换后的文本
     */
    private processNode(node: Node | null): string {
        if (!node) return '';

        // 文本节点
        if (node.nodeType === 3) {
            return node.nodeValue || '';
        }

        // 元素节点
        if (node.nodeType === 1) {
            const element = node as Element;
            const tagName = element.nodeName.toLowerCase();
            let content = '';

            // 处理子节点
            if (element.childNodes) {
                for (let i = 0; i < element.childNodes.length; i++) {
                    content += this.processNode(element.childNodes[i]);
                }
            }

            return this.handleElement(tagName, content, element);
        }

        return '';
    }

    /**
     * 处理特定HTML元素
     * @param tagName - 标签名
     * @param content - 内容
     * @param element - DOM元素
     * @returns 处理后的内容
     */
    private handleElement(tagName: string, content: string, element: Element): string {
        switch (tagName) {
            case 'h1':
                return `# ${content}\n\n`;
            case 'h2':
                return `## ${content}\n\n`;
            case 'h3':
                return `### ${content}\n\n`;
            case 'h4':
                return `#### ${content}\n\n`;
            case 'h5':
                return `##### ${content}\n\n`;
            case 'h6':
                return `###### ${content}\n\n`;

            case 'p':
                return `${content}\n\n`;

            case 'br':
                return '\n';

            case 'strong':
            case 'b':
                return `**${content}**`;

            case 'em':
            case 'i':
                return `*${content}*`;

            case 'code':
                return `\`${content}\``;

            case 'pre':
                return `\`\`\`\n${content}\n\`\`\`\n\n`;

            case 'a':
                const href = this.getAttribute(element, 'href');
                return href ? `[${content}](${href})` : content;

            case 'img':

                const src = this.getAttribute(element, 'src');
                const alt = this.getAttribute(element, 'alt') || '';
                return src ? `![${alt}](${src})` : '';

            case 'ul':
                return `${content}\n`;

            case 'ol':
                return `${content}\n`;

            case 'li':
                const parent = element.parentNode;
                const isOrdered = parent && parent.nodeName.toLowerCase() === 'ol';
                const prefix = isOrdered ? '1. ' : '- ';
                return `${prefix}${content}\n`;

            case 'blockquote':
                return content.split('\n').map(line => `> ${line}`).join('\n') + '\n\n';

            case 'table':
                return this.handleTable(element);

            case 'span':
                // 处理KaTeX数学公式
                if (this.hasClass(element, 'katex')) {
                    return this.handleKatex(element);
                }
                return content;

            case 'math':
                // 直接处理MathML
                return this.handleMathML(element);

            case 'hr':
                return '---\n\n';

            // 忽略这些容器标签，只返回内容
            case 'html':
            case 'body':
            case 'head':
            case 'div':
            case 'section':
            case 'article':
            case 'main':
            case 'header':
            case 'footer':
            case 'aside':
            case 'nav':
            case 'thead':
            case 'tbody':
            case 'tfoot':
                return content;

            default:
                return content;
        }
    }

    /**
     * 获取元素属性
     * @param element - DOM元素
     * @param name - 属性名
     * @returns 属性值
     */
    private getAttribute(element: Element, name: string): string | null {
        if (!element.getAttribute) return null;
        return element.getAttribute(name);
    }

    /**
     * 检查元素是否包含指定的class
     * @param element - DOM元素
     * @param className - 类名
     * @returns 是否包含该类
     */
    private hasClass(element: Element, className: string): boolean {
        const classAttr = this.getAttribute(element, 'class');
        if (!classAttr) return false;
        return classAttr.split(/\s+/).includes(className);
    }

    /**
     * 查找子元素
     * @param parent - 父元素
     * @param tagName - 标签名
     * @returns 找到的元素
     */
    private querySelector(parent: Element, tagName: string): Element | null {
        if (!parent.childNodes) return null;

        for (let i = 0; i < parent.childNodes.length; i++) {
            const child = parent.childNodes[i];
            if (child.nodeType === 1 && child.nodeName.toLowerCase() === tagName.toLowerCase()) {
                return child as Element;
            }
            // 递归查找
            const found = this.querySelector(child as Element, tagName);
            if (found) return found;
        }
        return null;
    }

    /**
     * 处理KaTeX数学公式
     * @param katexElement - KaTeX元素
     * @returns LaTeX格式的数学公式
     */
    private handleKatex(katexElement: Element): string {
        // 首先尝试从annotation标签获取LaTeX
        const annotation = this.findAnnotation(katexElement);
        if (annotation) {
            const latex = this.getTextContent(annotation);
            return `\\(${latex}\\)`;
        }

        // 如果没有annotation，尝试从MathML转换
        const mathml = this.querySelector(katexElement, 'math');
        if (mathml) {
            return this.handleMathML(mathml);
        }

        // 如果都没有，返回原始内容
        return this.getTextContent(katexElement) || '';
    }

    /**
     * 查找annotation元素
     * @param element - 父元素
     * @returns annotation元素
     */
    private findAnnotation(element: Element): Element | null {
        if (!element.childNodes) return null;

        for (let i = 0; i < element.childNodes.length; i++) {
            const child = element.childNodes[i];
            if (child.nodeType === 1) {
                const childElement = child as Element;
                if (childElement.nodeName.toLowerCase() === 'annotation' &&
                    this.getAttribute(childElement, 'encoding') === 'application/x-tex') {
                    return childElement;
                }
                // 递归查找
                const found = this.findAnnotation(childElement);
                if (found) return found;
            }
        }
        return null;
    }

    /**
     * 获取元素的文本内容
     * @param element - DOM元素
     * @returns 文本内容
     */
    private getTextContent(element: Node): string {
        if (!element) return '';
        if (element.nodeType === 3) return element.nodeValue || '';

        let text = '';
        if (element.childNodes) {
            for (let i = 0; i < element.childNodes.length; i++) {
                text += this.getTextContent(element.childNodes[i]);
            }
        }
        return text;
    }

    /**
     * 处理MathML元素
     * @param mathElement - MathML元素
     * @returns LaTeX格式的数学公式
     */
    private handleMathML(mathElement: Element): string {
        try {
            // 首先尝试从annotation获取LaTeX
            const annotation = this.findAnnotation(mathElement);
            if (annotation) {
                const latex = this.getTextContent(annotation);
                return `\\(${latex}\\)`;
            }

            // 使用mathml-to-latex库转换
            const mathmlString = this.serializeElement(mathElement);
            const latex = MathMLToLaTeX.convert(mathmlString);
            return `\\(${latex}\\)`;
        } catch (error) {
            console.warn('MathML转换失败:', error);
            // 回退到原始文本
            return this.getTextContent(mathElement) || '';
        }
    }

    /**
     * 序列化元素为字符串
     * @param element - DOM元素
     * @returns 序列化后的字符串
     */
    private serializeElement(element: Element): string {
        // 简单的序列化实现
        if (!element || element.nodeType !== 1) return '';

        const tagName = element.nodeName;
        let result = `<${tagName}`;

        // 添加属性
        if (element.attributes) {
            for (let i = 0; i < element.attributes.length; i++) {
                const attr = element.attributes[i];
                result += ` ${attr.name}="${attr.value}"`;
            }
        }

        result += '>';

        // 添加子节点
        if (element.childNodes) {
            for (let i = 0; i < element.childNodes.length; i++) {
                const child = element.childNodes[i];
                if (child.nodeType === 1) {
                    result += this.serializeElement(child as Element);
                } else if (child.nodeType === 3) {
                    result += child.nodeValue || '';
                }
            }
        }

        result += `</${tagName}>`;
        return result;
    }

    /**
     * 处理表格
     * @param table - 表格元素
     * @returns Markdown格式的表格
     */
    private handleTable(table: Element): string {
        const rows = this.getElementsByTagName(table, 'tr');
        if (rows.length === 0) return '';

        let result = '';
        let isFirstRow = true;

        for (const row of rows) {
            const cells = [
                ...this.getElementsByTagName(row, 'td'),
                ...this.getElementsByTagName(row, 'th')
            ];
            const cellContents = cells.map(cell => {
                const content = this.processNode(cell).trim().replace(/\n/g, ' ');
                return content;
            });

            result += '| ' + cellContents.join(' | ') + ' |\n';

            // 添加分隔行（在第一行后）
            if (isFirstRow) {
                result += '| ' + cells.map(() => '---').join(' | ') + ' |\n';
                isFirstRow = false;
            }
        }

        return result + '\n';
    }

    /**
     * 获取指定标签名的子元素
     * @param parent - 父元素
     * @param tagName - 标签名
     * @returns 元素数组
     */
    private getElementsByTagName(parent: Element, tagName: string): Element[] {
        const result: Element[] = [];
        if (!parent.childNodes) return result;

        const processNode = (node: Node): void => {
            if (node.nodeType === 1) {
                const element = node as Element;
                if (element.nodeName.toLowerCase() === tagName.toLowerCase()) {
                    result.push(element);
                }
                if (element.childNodes) {
                    for (let i = 0; i < element.childNodes.length; i++) {
                        processNode(element.childNodes[i]);
                    }
                }
            }
        };

        for (let i = 0; i < parent.childNodes.length; i++) {
            processNode(parent.childNodes[i]);
        }

        return result;
    }
}

/**
 * 便捷函数：将HTML转换为Markdown
 * @param html - 输入的HTML字符串
 * @returns 转换后的Markdown字符串
 */
export function htmlToMarkdown(html: string): string {
    const converter = new HtmlToMarkdownConverter();
    return converter.convert(html);
}

// 测试HTML示例
const testHtml = `
<table style="border-collapse: collapse; width: 100%; background-color: transparent;">
    <thead>
        <tr>
            <th>类型</th>
            <th>示例</th>
        </tr>
    </thead>
    <tbody>
        <tr>
            <td>数学公式</td>
            <td>测试 <span class="katex relative">
                <span class="katex-mathml">
                    <math xmlns="http://www.w3.org/1998/Math/MathML">
                        <semantics>
                            <mrow><msup><mi>x</mi><mn>2</mn></msup></mrow>
                            <annotation encoding="application/x-tex">x^2</annotation>
                        </semantics>
                    </math>
                </span>
            </span></td>
        </tr>
        <tr>
            <td>数学公式</td>
            <td>测试 <span class="katex relative">
                <span class="katex-mathml">
                    <math xmlns="http://www.w3.org/1998/Math/MathML">
                        <semantics>
                            <mrow><mn>2</mn><mi>x</mi></mrow>
                            <annotation encoding="application/x-tex">2x</annotation>
                        </semantics>
                    </math>
                </span>
            </span></td>
        </tr>
    </tbody>
</table>
`;

// 测试转换
export function runTest(): void {
    console.log('转换结果:');
    console.log(htmlToMarkdown(testHtml));
}

// 默认导出
export default HtmlToMarkdownConverter;