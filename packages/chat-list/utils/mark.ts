import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkMath from 'remark-math';
import remarkMathSlash from 'remark-math-slash';

import rehypeMathjax from 'rehype-mathjax';
import rehypeKatex from 'rehype-katex';
import remarkStringify from 'remark-stringify';
import remarkEchart from './remark-echart';
import remarkSvgInline from './remark-svg';
import remarkGfm from 'remark-gfm';
import remarkInfographic from './remark-infographic';
import { unified } from 'unified';
import { renderEChart } from './chart'
import { visit } from 'unist-util-visit';
import { toHtml } from 'hast-util-to-html';
import type { Plugin } from 'unified';

import { svgAsPng, proxyImage, getImgSize } from './img';
import mermaid from 'mermaid';
import { renderToString } from 'katex';
// import { toPng } from 'html-to-image';
import html2canvas from 'html2canvas';
import rehypeLatexToMathml from './rehype-latex-to-mathml';
import rehypeLatexPreserve from './rehype-latex-preserve';
import { TABLE_PRESETS } from 'chat-list/types/table-styles';
import { WORD_STYLE_CONFIG_KEY } from 'chat-list/config/word-style';

mermaid.initialize({
    theme: 'neutral',
    startOnLoad: false,
});

let __mermaid_id_counter = 0;

function isDrawioXml(script: string): boolean {
    const content = script?.trim();
    if (!content) return false;
    return content.startsWith('<mxGraphModel') || content.includes('<mxfile');
}

function normalizeMxGraphXml(content: string): string {
    const xml = content.trim();
    if (!xml) return xml;
    if (xml.startsWith('<mxGraphModel')) return xml;
    if (!xml.includes('<mxfile')) return xml;

    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(xml, 'text/xml');
        const graphModel = doc.querySelector('mxGraphModel');
        if (graphModel) {
            return graphModel.outerHTML;
        }
    } catch (error) {
        console.error('[Drawio] normalize xml error:', error);
    }

    return xml;
}

// 自定义 remark 插件：在 mdast 中将 ```drawio 代码块渲染为内联 SVG HTML
const remarkDrawioPlugin: Plugin = function () {
    return async function transformer(tree) {
        const promises: Promise<void>[] = [];

        visit(tree, 'code', (node: any) => {
            const language = (node.lang || '').toLowerCase();
            const code = node.value || '';
            const isDrawioLanguage = ['drawio', 'draw-io', 'mxgraph'].includes(language);
            const canRenderAsXml = isDrawioLanguage || (language === 'xml' && isDrawioXml(code));

            if (!canRenderAsXml || !code.trim()) {
                return;
            }

            promises.push((async () => {
                try {
                    const { Graph, ModelXmlSerializer, FitPlugin } = await import('@maxgraph/core');
                    const host = document.createElement('div');
                    host.style.position = 'fixed';
                    host.style.left = '-2000px';
                    host.style.top = '-2000px';
                    host.style.overflow = 'visible';
                    host.style.width = '1200px';
                    host.style.height = '800px';
                    host.style.background = '#ffffff';
                    document.body.appendChild(host);

                    let graph: any = null;
                    try {
                        graph = new Graph(host);
                        graph.setEnabled(false);
                        graph.popupMenuHandler?.setEnabled(false);

                        const serializer = new ModelXmlSerializer((graph as any).model);
                        serializer.import(normalizeMxGraphXml(code));

                        const fitPlugin = graph.getPlugin<InstanceType<typeof FitPlugin>>('FitPlugin');
                        if (fitPlugin && typeof (fitPlugin as any).fit === 'function') {
                            (fitPlugin as any).fit();
                        } else if (typeof (graph as any).fit === 'function') {
                            (graph as any).fit();
                            (graph as any).center?.();
                        }

                        const bounds = graph.getGraphBounds?.();
                        if (bounds && Number.isFinite(bounds.width) && Number.isFinite(bounds.height) && bounds.width > 0 && bounds.height > 0) {
                            const padding = 24;
                            const exportWidth = Math.ceil(bounds.width + padding * 2);
                            const exportHeight = Math.ceil(bounds.height + padding * 2);
                            host.style.width = `${Math.max(320, exportWidth)}px`;
                            host.style.height = `${Math.max(240, exportHeight)}px`;

                            const dx = padding - bounds.x;
                            const dy = padding - bounds.y;
                            if (graph.view?.scaleAndTranslate) {
                                graph.view.scaleAndTranslate(1, dx, dy);
                            } else if (graph.view?.setTranslate) {
                                graph.view.setTranslate(dx, dy);
                                graph.view.setScale?.(1);
                            }
                        }

                        const captureWidth = Math.max(host.scrollWidth, host.clientWidth, 320);
                        const captureHeight = Math.max(host.scrollHeight, host.clientHeight, 240);
                        const canvas = await html2canvas(host, {
                            backgroundColor: '#ffffff',
                            width: captureWidth,
                            height: captureHeight,
                            windowWidth: captureWidth,
                            windowHeight: captureHeight,
                            scrollX: 0,
                            scrollY: 0
                        });

                        const dataUrl = canvas.toDataURL('image/png');
                        node.type = 'html';
                        node.value = `<img src="${dataUrl}" width="${canvas.width}" height="${canvas.height}" alt="drawio" />`;
                        node.lang = undefined;
                    } finally {
                        try {
                            graph?.destroy?.();
                        } catch (error) {
                            console.error('[Drawio] destroy error:', error);
                        }
                        document.body.removeChild(host);
                    }
                } catch (error) {
                    console.error('[Drawio] rendering error:', error);
                }
            })());
        });

        await Promise.all(promises);
    };
};

// 自定义 remark 插件：在 mdast 中将 ```mermaid 代码块渲染为内联 SVG HTML
const remarkMermaidPlugin: Plugin = function () {
    return async function transformer(tree) {
        const promises: Promise<void>[] = [];

        visit(tree, 'code', (node: any) => {
            if (node.lang === 'mermaid' || node.meta === 'mermaid') {
                const code = node.value || '';
                promises.push((async () => {
                    try {
                        const desiredWidth = (typeof window !== 'undefined') ? Math.max(900, Math.round(window.innerWidth * 0.9)) : 900;

                        const processSvg = (raw: string) => {
                            let svg = raw;
                            try {
                                if (typeof window !== 'undefined' && raw) {
                                    const parser = new DOMParser();
                                    const doc = parser.parseFromString(raw, 'text/html');
                                    const svgEl = doc.querySelector('svg') as SVGElement;
                                    svgEl.removeAttribute('style');
                                    svgEl.removeAttribute('width');
                                    svgEl.removeAttribute('height');

                                    // 尝试从 viewBox 或 width/height 属性读取自然尺寸
                                    let maxWidthPx = desiredWidth;
                                    try {
                                        const vb = svgEl.getAttribute('viewBox') || '';
                                        let naturalW: number | null = null;
                                        let naturalH: number | null = null;

                                        if (vb) {
                                            const nums = vb.match(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g);
                                            if (nums && nums.length >= 4) {
                                                naturalW = parseFloat(nums[2]);
                                                naturalH = parseFloat(nums[3]);
                                            }
                                        }

                                        if ((!isFinite(naturalW as number) || !isFinite(naturalH as number))) {
                                            const wAttr = svgEl.getAttribute('width');
                                            const hAttr = svgEl.getAttribute('height');
                                            if (wAttr && hAttr) {
                                                const w = parseFloat(wAttr as string);
                                                const h = parseFloat(hAttr as string);
                                                if (isFinite(w) && isFinite(h)) {
                                                    naturalW = w;
                                                    naturalH = h;
                                                }
                                            }
                                        }

                                        if (isFinite(naturalW as number) && isFinite(naturalH as number)) {
                                            const nw = naturalW as number;
                                            const nh = naturalH as number;
                                            const isTall = nh > nw;
                                            const maxScale = isTall ? 1 : 3.0;
                                            const capped = Math.min(desiredWidth, nw * maxScale);
                                            maxWidthPx = Math.max(nw, Math.min(capped, desiredWidth));
                                        }
                                    } catch (e) {
                                        console.error('viewBox parse error:', e);
                                    }

                                    svgEl.setAttribute('style', `width:100%; display:block; max-width:${Math.round(maxWidthPx)}px;`);
                                    svgEl.setAttribute('preserveAspectRatio', 'xMinYMid meet');
                                    svg = new XMLSerializer().serializeToString(svgEl);
                                }
                            } catch (e) {
                                console.error('SVG adjust error:', e);
                            }
                            return svg;
                        };

                        const id = `mermaid-${Date.now()}-${__mermaid_id_counter++}`;

                        try {
                            const { svg: svgCode } = await mermaid.render(id, code);
                            const finalSvg = processSvg(svgCode);
                            node.type = 'html';
                            node.value = finalSvg;
                            node.lang = undefined;
                        } catch (e) {
                            console.error('Mermaid rendering error:', e);
                        }
                    } catch (error) {
                        console.error('Mermaid rendering error:', error);
                    }
                })());
            }
        });

        await Promise.all(promises);
    };
};

// SVG 转 PNG 插件
const svgToImagePlugin: Plugin<[], any> = function () {
    return async function transformer(tree) {
        const promises: Promise<void>[] = [];

        visit(tree, ['element', 'raw'], (node: any) => {

            if (node.tagName === 'svg') {
                promises.push(
                    (async () => {
                        try {
                            const svgString = toHtml(node);
                            const desiredWidth = (typeof window !== 'undefined') ? Math.max(900, Math.round(window.innerWidth * 0.9)) : 900;
                            const div = document.createElement('div');
                            div.style.position = 'fixed';
                            div.style.left = '-2000px';
                            div.style.top = '-2000px';
                            div.style.width = `${desiredWidth}px`;
                            div.innerHTML = svgString;
                            document.body.appendChild(div);
                            const { width, height, data } = await svgAsPng(div.childNodes[0] as SVGElement, 2);
                            document.body.removeChild(div);
                            // 修改节点为 img，保留合理的像素大小（在这里缩放回一半以配合 DPR=2 的处理）
                            node.tagName = 'img';
                            node.properties = {
                                ...node.properties,
                                src: data,
                                width: `${Math.round(width / 2)}`,
                                height: `${Math.round(height / 2)}`,
                                alt: 'none'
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
                            const svgString = node.value;
                            const desiredWidth = (typeof window !== 'undefined') ? Math.max(900, Math.round(window.innerWidth * 0.9)) : 900;
                            const div = document.createElement('div');
                            div.style.position = 'fixed';
                            div.style.left = '-2000px';
                            div.style.top = '-2000px';
                            div.style.width = `${desiredWidth}px`;
                            div.style.height = 'auto';
                            div.innerHTML = svgString;
                            document.body.appendChild(div);
                            const { width, height, data } = await svgAsPng(div.childNodes[0] as SVGElement, 2);
                            document.body.removeChild(div);
                            node.type = 'element';
                            node.tagName = 'img';
                            node.properties = {
                                ...node.properties,
                                src: data,
                                width: `${Math.round(width / 2)}`,
                                height: `${Math.round(height / 2)}`,
                                alt: 'none'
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

// 自定义 rehype 插件：把远程图片在 markdown->html 阶段就转成 base64，并补全 width/height。
// 仅当 opts.proxyImages 为 true 时启用（ONLYOFFICE 文档导出场景）：
//   callCommand 沙箱内 Api.CreateImage 拿不到远程资源，必须先经 proxyImage 转成 base64；
//   已经是 data:image/...;base64, 的 src（如 svgToImagePlugin 产物）跳过。
// 宽高处理：读取图片真实尺寸，把 width/height 补全并保持原始宽高比（超宽等比压缩到 MAX_W），
//   避免执行端对缺失的一边退回 100px/400px 把图拉变形。
const proxyImagePlugin: Plugin<[{ proxyImages?: boolean }], any> = function (opts) {
    const enabled = !!opts?.proxyImages;
    return async function transformer(tree: any) {
        if (!enabled) return;
        const promises: Promise<void>[] = [];

        visit(tree, 'element', (node: any) => {
            if (node.tagName !== 'img') return;
            const props = node.properties || {};
            const src = props.src;
            if (typeof src !== 'string' || !src) return;
            if (/^data:image\/[a-zA-Z]+;base64,/i.test(src)) return;

            promises.push((async () => {
                try {
                    const b64 = await proxyImage(src);
                    if (!b64) { console.warn('[mark] 图片转 base64 失败，保留原 src:', src); return; }
                    props.src = b64;
                    // 读取真实尺寸，补全 width/height 并保持原始宽高比
                    try {
                        const size = await getImgSize(b64);
                        const natW = Number(size && size.width);
                        const natH = Number(size && size.height);
                        if (isFinite(natW) && isFinite(natH) && natW > 0 && natH > 0) {
                            // 以「显式给出的宽度（或高度）」决定显示尺寸，另一侧按自然比例算出；
                            // 都没给时用自然尺寸。
                            const givenW = parseFloat(props.width);
                            const givenH = parseFloat(props.height);
                            let w: number;
                            let h: number;
                            if (isFinite(givenW) && givenW > 0) {
                                w = givenW;
                                h = Math.round(givenW * natH / natW);
                            } else if (isFinite(givenH) && givenH > 0) {
                                h = givenH;
                                w = Math.round(givenH * natW / natH);
                            } else {
                                w = natW;
                                h = natH;
                            }
                            // 超宽时等比缩放到最大显示宽度，避免超出页面
                            const MAX_W = 600;
                            if (w > MAX_W) {
                                const r = MAX_W / w;
                                w = MAX_W;
                                h = Math.round(h * r);
                            }
                            props.width = String(w);
                            props.height = String(h);
                        }
                    } catch (e) {
                        console.warn('[mark] 计算图片实际尺寸失败，使用原宽高:', e);
                    }
                } catch (e) {
                    console.warn('[mark] 图片转 base64 异常，保留原 src:', src, e);
                }
            })());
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

// 将 TableStyle 的边框配置转换为 CSS 边框字符串
function borderCss(border: any): string {
    if (!border || border.type === 'nil') return 'none';
    // 对于 double 类型，使用固定的 3px 宽度以确保双线效果可见
    const width = border.type === 'double'
        ? '3px'
        : (border.size ? `${border.size / 8}px` : '1px');
    const color = border.color ? `#${border.color}` : '#000000';
    const type = border.type === 'double' ? 'double' : 'solid';
    return `${width} ${type} ${color}`;
}

// 为 HAST 节点合并内联样式
function mergeStyle(node: any, style: string): void {
    const existing = node.properties?.style || '';
    node.properties = {
        ...node.properties,
        style: existing ? `${existing};${style}` : style,
    };
}

// 从 localStore(WORD_STYLE_CONFIG_KEY) 读取表格样式预设，默认使用三线表
function getTablePreset(): any {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            const raw = window.localStorage.getItem(WORD_STYLE_CONFIG_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                const theme = parsed?.table?.theme || 'THREE_LINE';
                return TABLE_PRESETS[theme] || TABLE_PRESETS.THREE_LINE;
            }
        }
    } catch (error) {
        console.error('[mark] load table style config error:', error);
    }
    return TABLE_PRESETS.THREE_LINE;
}


// 自定义 rehype 插件：为 Markdown 生成的表格添加内联 CSS 样式
// 默认使用三线表样式，可通过 localStore(WORD_STYLE_CONFIG_KEY) 中的 table.theme 切换主题
const tableStylePlugin: Plugin<[], any> = function () {
    return function transformer(tree: any) {
        const preset: any = getTablePreset();
        const borders = preset.borders || {};

        visit(tree, 'element', (node: any) => {
            if (node.tagName !== 'table') return;

            // 表格元素本身
            let tableStyle = 'border-collapse:collapse;width:100%;';
            if (borders.outer) {
                tableStyle += `border:${borderCss(borders.outer)};`;
            }
            mergeStyle(node, tableStyle);

            const children = node.children || [];
            const thead = children.find((c: any) => c.tagName === 'thead');
            const tbody = children.find((c: any) => c.tagName === 'tbody');
            const tfoot = children.find((c: any) => c.tagName === 'tfoot');

            // 表头
            if (thead) {
                const headerStyle = preset.cells?.header || {};
                const rows = (thead.children || []).filter((c: any) => c.tagName === 'tr');
                rows.forEach((row: any, i: number) => {
                    const cells = (row.children || []).filter((c: any) => c.tagName === 'th' || c.tagName === 'td');
                    const isLastRow = i === rows.length - 1;
                    cells.forEach((cell: any, j: number) => {
                        const cellStyle = [
                            `background-color:${headerStyle.backgroundColor ? `#${headerStyle.backgroundColor}` : 'transparent'}`,
                            `color:${headerStyle.fontColor ? `#${headerStyle.fontColor}` : '#000000'}`,
                            `font-weight:${headerStyle.bold ? 'bold' : 'normal'}`,
                            'padding:8px 12px',
                            'text-align:center',
                            `border-top:${i === 0 ? borderCss(borders.headerTop || borders.outer) : (borders.innerHorizontal ? borderCss(borders.innerHorizontal) : 'none')}`,
                            `border-bottom:${isLastRow ? borderCss(borders.headerBottom) : (borders.innerHorizontal ? borderCss(borders.innerHorizontal) : 'none')}`,
                            `border-left:${j === 0 ? (borders.outer ? borderCss(borders.outer) : 'none') : (borders.innerVertical ? borderCss(borders.innerVertical) : 'none')}`,
                            `border-right:${j === cells.length - 1 ? (borders.outer ? borderCss(borders.outer) : 'none') : (borders.innerVertical ? borderCss(borders.innerVertical) : 'none')}`,
                        ].join(';');
                        mergeStyle(cell, cellStyle);
                    });
                });
            }

            // 表体
            if (tbody) {
                const dataRows = preset.cells?.dataRows || {};
                const rows = (tbody.children || []).filter((c: any) => c.tagName === 'tr');
                rows.forEach((row: any, i: number) => {
                    // 隔行变色
                    let rowStyle: any;
                    if (dataRows.odd && dataRows.even) {
                        rowStyle = i % 2 === 0 ? dataRows.odd : dataRows.even;
                    } else {
                        rowStyle = dataRows.default;
                    }
                    const isLastRow = i === rows.length - 1;
                    const cells = (row.children || []).filter((c: any) => c.tagName === 'th' || c.tagName === 'td');
                    cells.forEach((cell: any, j: number) => {
                        const cellStyle = [
                            `background-color:${rowStyle?.backgroundColor ? `#${rowStyle.backgroundColor}` : 'transparent'}`,
                            `color:${rowStyle?.fontColor ? `#${rowStyle.fontColor}` : '#000000'}`,
                            'font-weight:normal',
                            'padding:6px 12px',
                            `border-top:${i > 0 && borders.innerHorizontal ? borderCss(borders.innerHorizontal) : 'none'}`,
                            `border-bottom:${isLastRow ? borderCss(borders.tableBottom) : (borders.innerHorizontal ? borderCss(borders.innerHorizontal) : 'none')}`,
                            `border-left:${j === 0 ? (borders.outer ? borderCss(borders.outer) : 'none') : (borders.innerVertical ? borderCss(borders.innerVertical) : 'none')}`,
                            `border-right:${j === cells.length - 1 ? (borders.outer ? borderCss(borders.outer) : 'none') : (borders.innerVertical ? borderCss(borders.innerVertical) : 'none')}`,
                        ].join(';');
                        mergeStyle(cell, cellStyle);
                    });
                });
            }

            // 页脚
            if (tfoot) {
                const rows = (tfoot.children || []).filter((c: any) => c.tagName === 'tr');
                rows.forEach((row: any, i: number) => {
                    const isLastRow = i === rows.length - 1;
                    const cells = (row.children || []).filter((c: any) => c.tagName === 'th' || c.tagName === 'td');
                    cells.forEach((cell: any) => {
                        const cellStyle = [
                            'background-color:transparent',
                            'color:#000000',
                            'padding:6px 12px',
                            `border-bottom:${isLastRow ? borderCss(borders.tableBottom) : 'none'}`,
                        ].join(';');
                        mergeStyle(cell, cellStyle);
                    });
                });
            }
        });
    };
};

// 自定义 rehype 插件：仅将代码块 <pre> 包裹在单单元格表格中
const wrapCodeBlockInTable: Plugin<[], any> = function () {
    return function transformer(tree: any) {
        const wrap = (node: any): void => {
            if (!node || !Array.isArray(node.children)) return;
            for (let i = 0; i < node.children.length; i++) {
                const child = node.children[i];
                if (child && child.type === 'element' && child.tagName === 'pre') {
                    node.children[i] = {
                        type: 'element',
                        tagName: 'table',
                        properties: {},
                        children: [
                            { type: 'element', tagName: 'tbody', properties: {}, children: [
                                { type: 'element', tagName: 'tr', properties: {}, children: [
                                    { type: 'element', tagName: 'td', properties: { style: 'background-color:#F2F2f2;', 'data-cell-margin': '4pt 6pt' }, children: [child] },
                                ] },
                            ] },
                        ],
                    };
                } else {
                    wrap(child);
                }
            }
        };
        wrap(tree);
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
        .use(remarkMermaidPlugin as any)
        .use(remarkDrawioPlugin as any)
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
        .use(remarkInfographic as any)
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

/**
 * 将 Markdown 转换为 HTML，数学公式直接以 MathML 节点插入（不包裹 katex 标签）。
 * 基于 buildHtmlWithKatex 管线，使用 rehypeKatex 替换为 rehypeLatexToMathml。
 */
export const markToHtml = async (text: string): Promise<string> => {
    const file = await unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMath)
        .use(remarkMathSlash)
        .use(remarkMermaidPlugin as any)
        .use(remarkDrawioPlugin as any)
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
        .use(remarkInfographic as any)
        .use(preserveHtmlPlugin)
        .use(remarkRehype, {
            allowDangerousHtml: true,
            allowDangerousCharacters: true
        } as any)
        .use(rehypeLatexToMathml)
        .use(svgToImagePlugin)
        .use(tableStylePlugin)
        .use(wrapCodeBlockInTable)
        .use(rehypeStringify, {
            allowDangerousHtml: true,
            allowDangerousCharacters: true
        })
        .process(text);

    return String(file);
};

/**
 * 将 Markdown 转换为 HTML，公式以 <math-inline>/<math-display> 自定义元素保留 LaTeX 原文
 * （data-latex 属性），供下游（如 ONLYOFFICE 插件）通过 doc.AddMathEquation(latex, "latex")
 * 重建公式，而不是依赖 paste-html 对 MathML 的支持。
 *
 * 与 markToHtml 的唯一差异：用 rehypeLatexPreserve 替换 rehypeLatexToMathml，
 * 其余富内容处理（表格样式、svg->img、代码块包裹、mermaid/drawio/echart）完全一致。
 */
export const markToHtmlWithLatex = async (text: string, options?: { proxyImages?: boolean }): Promise<string> => {
    const file = await unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMath)
        .use(remarkMathSlash)
        .use(remarkMermaidPlugin as any)
        .use(remarkDrawioPlugin as any)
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
        .use(remarkInfographic as any)
        .use(preserveHtmlPlugin)
        .use(remarkRehype, {
            allowDangerousHtml: true,
            allowDangerousCharacters: true
        } as any)
        .use(rehypeLatexPreserve)
        .use(svgToImagePlugin)
        .use(proxyImagePlugin, { proxyImages: options?.proxyImages })
        .use(tableStylePlugin)
        .use(wrapCodeBlockInTable)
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
        .use(remarkMermaidPlugin as any)
        .use(remarkDrawioPlugin as any)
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
        .use(remarkInfographic as any)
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

export function extractFrontMatter(markdownContent: string): Record<string, any> {
    // 匹配YAML front matter块
    const frontMatterRegex = /^---\s*\n([\s\S]*?)\n---/;
    const match = markdownContent.match(frontMatterRegex);

    if (!match) {
        return {};
    }

    const yamlContent = match[1];
    const frontMatter: Record<string, any> = {};

    // 按行分割
    const lines = yamlContent.split('\n');
    let currentKey = '';
    let currentIndent = 0;
    let arrayItems: string[] = [];
    let blockScalarType: string | null = null;
    let blockScalarLines: string[] = [];

    /**
     * Flush any pending block scalar value to frontMatter
     */
    function flushBlockScalar(): void {
        if (currentKey && blockScalarLines.length > 0) {
            const joined = blockScalarType === '|'
                ? blockScalarLines.join('\n')
                : blockScalarLines.join(' ');
            frontMatter[currentKey] = joined;
        }
        blockScalarLines = [];
        blockScalarType = null;
    }

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // 获取缩进级别
        const indent = line.search(/\S/);

        // If we are inside a block scalar, check if this line belongs to it
        if (blockScalarType !== null) {
            // Empty lines within block scalar are part of it
            if (!line.trim()) {
                blockScalarLines.push('');
                continue;
            }
            // Lines with indent > currentIndent continue the block scalar
            if (indent > currentIndent) {
                blockScalarLines.push(line.trim());
                continue;
            }
            // Otherwise, end of block scalar — flush and fall through to process as new key
            flushBlockScalar();
            currentKey = '';
        }

        // 跳过空行
        if (!line.trim()) {
            continue;
        }

        // 检查是否是数组项（以 - 开头）
        if (line.trim().startsWith('-')) {
            const item = line.trim().substring(1).trim();
            // 移除引号
            const cleanItem = item.replace(/^["']|["']$/g, '');
            arrayItems.push(cleanItem);
            continue;
        }

        // 如果之前在处理数组，现在遇到新的键值对，保存数组
        if (currentKey && arrayItems.length > 0) {
            frontMatter[currentKey] = arrayItems;
            arrayItems = [];
            currentKey = '';
        }

        // 匹配键值对
        const keyValueMatch = line.match(/^(\s*)([^:]+):\s*(.*)$/);
        if (keyValueMatch) {
            const key = keyValueMatch[2].trim();
            let value = keyValueMatch[3].trim();

            // If value is '|' or '>', start a block scalar
            if (value === '|' || value === '>') {
                currentKey = key;
                currentIndent = indent;
                blockScalarType = value;
                blockScalarLines = [];
                continue;
            }

            // 如果值为空，可能是数组或对象的开始
            if (!value) {
                currentKey = key;
                currentIndent = indent;
                continue;
            }

            // 移除引号
            value = value.replace(/^["']|["']$/g, '');

            // 尝试解析为数字
            if (/^\d+$/.test(value)) {
                frontMatter[key] = parseInt(value, 10);
            }
            // 尝试解析为浮点数
            else if (/^\d+\.\d+$/.test(value)) {
                frontMatter[key] = parseFloat(value);
            }
            // 尝试解析为布尔值
            else if (value === 'true' || value === 'false') {
                frontMatter[key] = value === 'true';
            }
            // 尝试解析为数组（逗号分隔）
            else if (value.includes(',')) {
                frontMatter[key] = value
                    .split(',')
                    .map(item => item.trim().replace(/^["']|["']$/g, ''))
                    .filter(item => item.length > 0);
            }
            // 字符串值
            else {
                frontMatter[key] = value;
            }

            currentKey = '';
        }
    }

    // Flush any remaining block scalar
    flushBlockScalar();

    // 处理最后可能剩余的数组
    if (currentKey && arrayItems.length > 0) {
        frontMatter[currentKey] = arrayItems;
    }

    // 将所有数组值转换为字符串（用逗号+空格连接）
    for (const key of Object.keys(frontMatter)) {
        if (Array.isArray(frontMatter[key])) {
            frontMatter[key] = frontMatter[key].join(', ');
        }
    }

    return frontMatter;
}

export function removeFrontMatter(markdownContent: string): string {
    // 匹配YAML front matter块（从开头到第二个 ---）
    const frontMatterRegex = /^---\s*\n[\s\S]*?\n---\s*\n?/;

    // 移除 front matter 并返回剩余内容
    return markdownContent.replace(frontMatterRegex, '');
}
