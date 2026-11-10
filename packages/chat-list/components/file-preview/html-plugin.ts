import type { PreviewPlugin, PreviewSource } from "@open-file-viewer/core";
import { buildWorkspaceFileUrl } from "chat-list/utils/workspace-file-url";
import { getWorkspacePreviewContext } from "./preview-workspace-context";

const HTML_EXTENSIONS = ['html', 'htm'];

/**
 * 读取 open-file-viewer 传入的文件源为文本
 * （File/Blob → text()；URL 字符串 → fetch；ArrayBuffer → TextDecoder）
 */
async function readSourceText(source: PreviewSource): Promise<string> {
    if (typeof source === "string") {
        const response = await fetch(source);
        if (!response.ok) {
            throw new Error(`Failed to fetch html file: ${response.status}`);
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

/** srcdoc 兜底：单文件渲染，相对资源（css/js/img）无法解析。 */
function renderHtmlSrcdoc(ctx: { viewport: HTMLElement }, html: string) {
    const container = document.createElement("div");
    container.style.height = "100%";
    container.style.overflow = "hidden";

    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.setAttribute("title", "HTML preview");
    iframe.style.cssText = "border:0;width:100%;height:100%;background:#ffffff;display:block;";
    // 兼容 srcdoc 不可用的旧内核：回退到 data URL
    if ("srcdoc" in iframe) {
        iframe.srcdoc = html;
    } else {
        iframe.src = "data:text/html;charset=utf-8," + encodeURIComponent(html);
    }

    container.append(iframe);
    ctx.viewport.append(container);

    return {
        destroy() {
            container.remove();
        }
    };
}

/**
 * HTML 预览插件（注册在 textPlugin 之前，接管 .html/.htm）。
 *
 * 有 workspace 上下文时（项目内文件）：iframe.src 指向 /workspace/:projectId/...，
 * 项目目录作为静态站点渲染——相对引用的 css/js/图片都能正确加载。
 * URL 由 workspace-file-url 决定（desk：本地项目打 desk server、远程项目打企业服务器；
 * 企业版 Web：同源）。无上下文时（聊天附件等）退回 srcdoc 单文件渲染。
 */
export function htmlPlugin(): PreviewPlugin {
    return {
        name: "html",
        match(file) {
            const ext = (file?.extension || "").toLowerCase();
            if (HTML_EXTENSIONS.includes(ext)) {
                return true;
            }
            return file?.mimeType === "text/html";
        },
        async render(ctx) {
            const ws = getWorkspacePreviewContext();

            if (ws && Number.isFinite(ws.projectId) && ws.filePath) {
                const container = document.createElement("div");
                container.style.height = "100%";
                container.style.overflow = "hidden";

                const iframe = document.createElement("iframe");
                iframe.setAttribute(
                    "sandbox",
                    "allow-scripts allow-same-origin allow-forms allow-popups",
                );
                iframe.setAttribute("title", "HTML preview");
                iframe.style.cssText = "border:0;width:100%;height:100%;background:#ffffff;display:block;";
                iframe.src = buildWorkspaceFileUrl(ws.projectId, ws.filePath);

                container.append(iframe);
                ctx.viewport.append(container);

                return {
                    destroy() {
                        container.remove();
                    }
                };
            }

            const html = await readSourceText(ctx.file.source);
            return renderHtmlSrcdoc(ctx, html);
        }
    };
}

export default htmlPlugin;
