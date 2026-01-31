import { visit } from 'unist-util-visit';
import type { Node } from 'unist';
import type { Plugin } from 'unified';
import { Infographic } from '@antv/infographic';

/**
 * Infographic 渲染配置选项
 */
export interface RemarkInfographicOptions {
    /**
     * 代码块语言标识符
     * @default 'infographic'
     */
    language?: string;

    /**
     * 输出宽度（像素）
     * @default 1200
     */
    width?: number;

    /**
     * 输出高度（像素）
     * @default 800
     */
    height?: number;

    /**
     * 是否返回 base64 图片数据
     * @default true
     */
    inlineImages?: boolean;
}

/**
 * 提取 infographic DSL 的函数
 */
function extractInfographicDSL(script: string): string {
    // 移除代码块标记
    let dsl = script
        .replace(/^```infographic\s*\n/, '')
        .replace(/```\s*$/, '')
        .trim();

    // 如果 DSL 不以 "infographic" 开头，添加前缀
    if (!dsl.startsWith('infographic')) {
        dsl = `infographic ${dsl}`;
    }

    return dsl;
}

/**
 * 渲染 infographic 为 SVG 字符串
 */
async function renderInfographicToSVG(dsl: string, width: number, height: number): Promise<string> {
    return new Promise((resolve, reject) => {
        try {
            // 创建临时容器
            const container = document.createElement('div');
            container.style.position = 'absolute';
            container.style.left = '-9999px';
            container.style.top = '0';
            container.style.width = `${width}px`;
            container.style.height = `${height}px`;
            container.style.visibility = 'hidden';
            document.body.appendChild(container);

            // 创建 infographic 实例
            const infographic = new Infographic({
                container: container,
                width: width,
                height: height,
                editable: false,
            });

            // 渲染 infographic - render 方法可能是同步的
            infographic.render(dsl);

            // 等待渲染完成（使用 setTimeout 让浏览器有机会渲染）
            setTimeout(async () => {
                // 尝试导出为 SVG
                try {
                    // 方法1: 尝试使用 toDataURL（如果可用）
                    // if (typeof (infographic).toDataURL === 'function') {
                    //     const dataUrl = await (infographic).toDataURL({
                    //         type: 'svg',
                    //         embedResources: true,
                    //         removeIds: true
                    //     });
                    //     console.log(dataUrl)

                    //     document.body.removeChild(container);
                    //     infographic.destroy();

                    //     // 移除 data:image/svg+xml;base64, 前缀
                    //     const data = dataUrl.replace(/^data:image\/svg\+xml;;charset=utf-8,/, '');
                    //     const svgString = decodeURIComponent(data);
                    //     console.log(svgString);
                    //     resolve(svgString);
                    //     return;
                    // }

                    // // 方法2: 手动从容器中提取 SVG
                    const svgElement = container.querySelector('svg');
                    if (svgElement) {
                        // 修改svg下的所有的foreignobject的width，增大5%,返回新的svg
                        const foreignObjects = svgElement.querySelectorAll('foreignObject');
                        foreignObjects.forEach((foreignObject) => {
                            const width = foreignObject.getAttribute('width');
                            const newWidth = parseFloat(width) * 1.02;
                            foreignObject.setAttribute('width', newWidth.toString());
                        });
                        const serializer = new XMLSerializer();
                        const svgString = serializer.serializeToString(svgElement);
                        document.body.removeChild(container);
                        infographic.destroy();
                        resolve(svgString);
                        return;
                    }

                    // 方法3: 尝试导出为 PNG（备用方案）
                    // if (typeof (infographic as any).toDataURL === 'function') {
                    //     const dataUrl = await (infographic).toDataURL({
                    //         type: 'png',
                    //     });
                    //     document.body.removeChild(container);
                    //     infographic.destroy();

                    //     // 创建 img 标签包装 PNG
                    //     const imgHtml = `<img src="${dataUrl}" style="width:100%;max-width:${width}px;" alt="none" />`;
                    //     resolve(imgHtml);
                    //     return;
                    // }

                    document.body.removeChild(container);
                    infographic.destroy();
                    reject(new Error('无法导出 Infographic'));
                } catch (exportError) {
                    // document.body.removeChild(container);
                    infographic.destroy();
                    reject(exportError);
                }
            }, 100);
        } catch (error) {
            reject(error);
        }
    });
}

/**
 * 自定义 remark 插件：在 mdast 中将 ```infographic 代码块渲染为内联 SVG HTML
 * 参考 remarkMermaidPlugin 的实现
 */
const remarkInfographicPlugin: Plugin = function (options: RemarkInfographicOptions = {}) {
    const language = options.language || 'infographic';
    const width = options.width || 1200;
    const height = options.height || 800;
    const inlineImages = options.inlineImages !== false;

    return async function transformer(tree: any) {
        const promises: Promise<void>[] = [];

        visit(tree, 'code', (node: any) => {
            if (node.lang === language || node.meta === language) {
                const code = node.value || '';

                if (!inlineImages) {
                    // 如果不需要内联图片，转换为 HTML 节点，保留原代码
                    node.type = 'html';
                    node.value = `<pre><code class="language-${language}">${code}</code></pre>`;
                    node.lang = undefined;
                    return;
                }

                promises.push((async () => {
                    try {
                        const dsl = extractInfographicDSL(code);
                        const svgContent = await renderInfographicToSVG(dsl, width, height);

                        // 如果返回的是 img 标签，直接使用
                        if (svgContent.startsWith('<img')) {
                            node.type = 'html';
                            node.value = svgContent;
                            node.lang = undefined;
                            return;
                        }

                        // 处理 SVG 字符串
                        let svg = svgContent;
                        try {
                            if (typeof window !== 'undefined' && svg) {
                                const parser = new DOMParser();
                                const doc = parser.parseFromString(svg, 'text/html');
                                const svgEl = doc.querySelector('svg') as SVGElement;

                                if (svgEl) {
                                    // 移除内联样式，使用外联样式
                                    svgEl.removeAttribute('style');
                                    svgEl.removeAttribute('width');
                                    svgEl.removeAttribute('height');

                                    // 设置响应式样式
                                    svgEl.setAttribute('style', `width:100%; display:block; max-width:${width}px;`);
                                    svgEl.setAttribute('preserveAspectRatio', 'xMinYMid meet');
                                    svg = new XMLSerializer().serializeToString(svgEl);
                                }
                            }
                        } catch (e) {
                            console.error('SVG adjust error:', e);
                        }

                        node.type = 'html';
                        node.value = svg;
                        node.lang = undefined;
                    } catch (error) {
                        console.error('Infographic rendering error:', error);
                        // 渲染失败时，保留原始代码块
                        node.type = 'html';
                        node.value = `<div class="error" style="color:red;padding:10px;border:1px solid red;">Infographic 渲染失败: ${(error as Error).message}</div>`;
                        node.lang = undefined;
                    }
                })());
            }
        });

        await Promise.all(promises);
    };
};

export default remarkInfographicPlugin;