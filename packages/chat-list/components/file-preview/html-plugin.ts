import type { PreviewPlugin, PreviewSource } from "@open-file-viewer/core";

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

/**
 * 自定义 HTML 预览插件（注册在 textPlugin 之前，接管 .html/.htm）。
 *
 * 使用 sandbox iframe 渲染完整 HTML 文档：
 * - <style>、内联 CSS、布局按浏览器原生方式还原，样式与外层页面完全隔离；
 * - sandbox="allow-scripts"（不带 allow-same-origin）：
 *   文档内的脚本可以执行，但无法访问外层页面的 DOM / Cookie / localStorage。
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
            const html = await readSourceText(ctx.file.source);

            const container = document.createElement("div");
            container.style.height = "100%";
            container.style.overflow = "hidden";

            const iframe = document.createElement("iframe");
            iframe.setAttribute("sandbox", "allow-scripts");
            iframe.setAttribute("title", "HTML 预览");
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
    };
}

export default htmlPlugin;