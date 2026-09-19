import type { PreviewPlugin, PreviewSource } from "@open-file-viewer/core";
import { buildHtmlForPreview } from "chat-list/utils";

const MARKDOWN_EXTENSIONS = ['md', 'markdown'];

/**
 * 读取 open-file-viewer 传入的文件源为文本
 * （File/Blob → text()；URL 字符串 → fetch；ArrayBuffer → TextDecoder）
 */
async function readSourceText(source: PreviewSource): Promise<string> {
    if (typeof source === "string") {
        const response = await fetch(source);
        if (!response.ok) {
            throw new Error(`Failed to fetch markdown file: ${response.status}`);
        }
        return new TextDecoder().decode(await response.arrayBuffer());
    }
    if (source instanceof Blob) {
        return await source.text();
    }
    if (source instanceof ArrayBuffer) {
        return new TextDecoder().decode(source);
    }
    return String(source);
}

/**
 * 自定义 Markdown 预览插件（注册在 textPlugin 之前，接管 .md/.markdown）。
 *
 * 与 open-file-viewer 内置 markdown 渲染（marked + DOMPurify）的区别：
 * 使用 chat-list 的 buildHtmlForPreview 管线渲染，
 * 图片会经过 imageStore / proxyImage 处理：
 * - 项目相对路径图片 → 通过当前项目文件服务读取转 base64
 * - http(s) 图片 → 服务端代理转 base64
 * 同时支持 KaTeX 公式、mermaid、drawio、ECharts 等增强渲染。
 */
export function markdownPlugin(): PreviewPlugin {
    return {
        name: "markdown",
        match(file) {
            const ext = (file?.extension || "").toLowerCase();
            if (MARKDOWN_EXTENSIONS.includes(ext)) {
                return true;
            }
            return file?.mimeType === "text/markdown";
        },
        async render(ctx) {
            const text = await readSourceText(ctx.file.source);

            const container = document.createElement("div");
            container.className = "ofv-markdown-body";
            container.style.height = "100%";
            container.style.overflow = "auto";

            const content = document.createElement("div");
            content.className = "ofv-markdown-content chat-list-markdown-preview";
            content.innerHTML = await buildHtmlForPreview(text);
            container.append(content);

            ctx.viewport.append(container);

            return {
                destroy() {
                    container.remove();
                }
            };
        }
    };
}

export default markdownPlugin;
