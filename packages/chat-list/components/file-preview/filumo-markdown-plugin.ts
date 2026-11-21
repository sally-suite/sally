import { createSession } from '@filumo/core';
import { createReadingFrame, type ViewerPlugin } from '@filumo/dom';
import { archive, code, csv, image, json, office, pdf, text, xml } from '@filumo/viewer';
import { buildHtmlForPreview } from 'chat-list/utils';

let markdownFilePath = '';

/** 当前正在预览的项目内路径，用来把 ./ 图片解析到该文件所在目录。 */
export function setMarkdownPreviewPath(path: string | undefined) {
    markdownFilePath = path?.split('?')[0] || '';
}

function directoryOf(path: string): string {
    const clean = path.split('?')[0];
    const slash = clean.lastIndexOf('/');
    return slash <= 0 ? '' : clean.slice(0, slash);
}

function joinProjectPath(dir: string, relative: string): string {
    const parts = dir.split('/').filter(Boolean);
    for (const part of relative.split('/')) {
        if (!part || part === '.') continue;
        if (part === '..') parts.pop();
        else parts.push(decodeURIComponent(part));
    }
    return parts.join('/');
}

/**
 * 供 Markdown 编辑器的「预览模式」复用：与 sallyMarkdownPlugin 相同的渲染管线
 * （KaTeX、Mermaid、项目相对路径图片改写）。
 */
export async function buildMarkdownPreviewHtml(markdown: string, filePath: string): Promise<string> {
    return buildHtmlForPreview(rewriteFileRelativeImages(markdown, filePath));
}

/**
 * 只改写相对当前文件的图片地址（./、../）。
 * 已经是项目根路径或 http(s) 的地址保持原样，继续走 buildHtmlForPreview 里的 imageStore。
 */
function rewriteFileRelativeImages(markdown: string, filePath: string): string {
    const dir = directoryOf(filePath);
    const rewrite = (url: string) => {
        const trimmed = url.trim();
        if (!trimmed.startsWith('./') && !trimmed.startsWith('../')) return url;
        return joinProjectPath(dir, trimmed);
    };
    return markdown
        .replace(/!\[([^\]]*)\]\((<[^>]+>|[^)\s]+)(\s+[^)]*)?\)/g, (full, alt, dest, title = '') => {
            const raw = dest.startsWith('<') ? dest.slice(1, -1) : dest;
            const next = rewrite(raw);
            if (next === raw) return full;
            const wrapped = dest.startsWith('<') ? `<${next}>` : next;
            return `![${alt}](${wrapped}${title || ''})`;
        })
        .replace(/(<img\b[^>]*\ssrc=["'])([^"']+)(["'])/gi, (_full, pre, src, post) => {
            return `${pre}${rewrite(src)}${post}`;
        });
}

/**
 * Filumo 自带 Markdown 不渲染公式，并且只接受 http/blob 图片。
 * 这里接管 .md，用系统的 buildHtmlForPreview（KaTeX、Mermaid、项目图片）。
 */
/** 引用保持稳定，避免 DocumentViewer 在渲染时重建会话。 */
export const filumoPreviewPlugins: ViewerPlugin[] = [
    sallyMarkdownPlugin(),
    sallyHtmlPlugin(),
    office(),
    pdf(),
    image(),
    text(),
    json(),
    csv(),
    xml(),
    code(),
    archive(),
];

export function sallyMarkdownPlugin(): ViewerPlugin {
    return {
        document: {
            id: 'sally-markdown',
            protocolVersion: 1,
            priority: 20,
            extensions: ['.md', '.markdown'],
            mimeTypes: ['text/markdown'],
            async detect(source) {
                const extension = source.name?.toLowerCase().match(/\.[^.]+$/)?.[0];
                if (extension) return extension === '.md' || extension === '.markdown';
                return source.mimeType?.split(';')[0]?.trim().toLowerCase() === 'text/markdown';
            },
            async load() {
                return {
                    async open(source, context) {
                        const bytes = await source.readAll(context.signal);
                        const text = new TextDecoder().decode(bytes);
                        return createSession({
                            sessionId: context.sessionId,
                            signal: context.signal,
                            source,
                            format: 'markdown',
                            data: { text },
                        });
                    },
                };
            },
        },
        async loadView() {
            return {
                async mount(context) {
                    const frame = createReadingFrame(context, 'sally-markdown', 'markdown');
                    const content = document.createElement('div');
                    content.className = 'markdown chat-list-markdown-preview';
                    content.style.height = '100%';
                    content.style.overflow = 'auto';
                    content.style.boxSizing = 'border-box';
                    content.style.padding = '16px 20px';
                    frame.body.append(content);
                    const text = (context.session.data as { text?: string })?.text || '';
                    try {
                        content.innerHTML = await buildHtmlForPreview(
                            rewriteFileRelativeImages(text, markdownFilePath),
                        );
                        frame.publish([]);
                    } catch (error) {
                        context.onError(error);
                        frame.state(error instanceof Error ? error.message : String(error), undefined, true);
                    }
                    return {
                        update(options) {
                            frame.update(options);
                        },
                        setActive(active) {
                            frame.setActive(active);
                        },
                        async dispose() {
                            frame.dispose();
                        },
                    };
                },
            };
        },
    };
}

/**
 * 聊天附件里的 HTML：sandbox iframe + srcdoc，脚本可跑，相对资源不解析。
 * 项目内 HTML 不走这里，由 HtmlWorkspacePreview 用 workspace URL 渲染。
 */
export function sallyHtmlPlugin(): ViewerPlugin {
    return {
        document: {
            id: 'sally-html',
            protocolVersion: 1,
            priority: 20,
            extensions: ['.html', '.htm'],
            mimeTypes: ['text/html'],
            async detect(source) {
                const extension = source.name?.toLowerCase().match(/\.[^.]+$/)?.[0];
                if (extension) return extension === '.html' || extension === '.htm';
                return source.mimeType?.split(';')[0]?.trim().toLowerCase() === 'text/html';
            },
            async load() {
                return {
                    async open(source, context) {
                        const bytes = await source.readAll(context.signal);
                        const text = new TextDecoder().decode(bytes);
                        return createSession({
                            sessionId: context.sessionId,
                            signal: context.signal,
                            source,
                            format: 'html',
                            data: { text },
                        });
                    },
                };
            },
        },
        async loadView() {
            return {
                async mount(context) {
                    const frame = createReadingFrame(context, 'sally-html', 'html');
                    const iframe = document.createElement('iframe');
                    iframe.setAttribute('sandbox', 'allow-scripts');
                    iframe.setAttribute('title', 'HTML preview');
                    iframe.style.cssText = 'border:0;width:100%;height:100%;background:#ffffff;display:block;';
                    const text = (context.session.data as { text?: string })?.text || '';
                    if ('srcdoc' in iframe) {
                        iframe.srcdoc = text;
                    } else {
                        iframe.src = 'data:text/html;charset=utf-8,' + encodeURIComponent(text);
                    }
                    frame.body.style.height = '100%';
                    frame.body.append(iframe);
                    frame.publish([]);
                    return {
                        update(options) {
                            frame.update(options);
                        },
                        setActive(active) {
                            frame.setActive(active);
                        },
                        async dispose() {
                            frame.dispose();
                        },
                    };
                },
            };
        },
    };
}
