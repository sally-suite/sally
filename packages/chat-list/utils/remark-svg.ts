// import { visit } from 'unist-util-visit';
// import { Node } from 'unist';
// import { VFile } from 'vfile';

// /**
//  * SVG 渲染函数类型
//  * @param svgCode - SVG 代码字符串
//  * @returns 返回 base64 编码的图片数据
//  */
// export type RenderSvgFn = (svgCode: string, height?: number, width?: number) => Promise<string>;

// /**
//  * 代码节点类型
//  */
// interface CodeNode extends Node {
//     type: 'code';
//     lang?: string;
//     value: string;
//     meta?: string;
// }

// /**
//  * 图片节点类型
//  */
// interface ImageNode extends Node {
//     type: 'image';
//     url: string;
//     alt?: string;
//     title?: string;
// }

// /**
//  * 插件配置选项
//  */
// export interface RemarkSvgOptions {
//     /**
//      * 渲染 SVG 的函数，接收 SVG 代码字符串，返回 base64 图片数据
//      */
//     renderSvg: RenderSvgFn;

//     /**
//      * 代码块语言标识符
//      * @default 'svg'
//      */
//     language?: string;

//     /**
//      * 图片的 alt 文本
//      * @default 'SVG Image'
//      */
//     altText?: string;
//     height?: number;
//     width?: number;
// }

// /**
//  * 将 SVG 代码块转换为图片的 remark 插件
//  * 
//  * @param options - 插件配置选项
//  * @returns remark 插件函数
//  */
// export default function remarkSvgToImage(options: RemarkSvgOptions) {
//     if (!options.renderSvg) {
//         throw new Error('renderSvg 函数是必需的');
//     }

//     const renderSvg = options.renderSvg;
//     const language = options.language || 'svg';
//     const altText = options.altText || 'SVG Image';
//     const height = options.height;
//     const width = options.width;
//     return async function transformer(tree: Node, file: VFile) {
//         // 收集所有 SVG 代码块
//         const svgNodes: CodeNode[] = [];
//         visit(tree, 'code', (node: CodeNode) => {
//             if (node.lang === language) {
//                 svgNodes.push(node);
//             }
//         });

//         // 如果没有 SVG 代码块，直接返回
//         if (svgNodes.length === 0) {
//             return;
//         }

//         // 为每个 SVG 代码块生成图片
//         for (const node of svgNodes) {
//             try {
//                 // 获取 SVG 代码
//                 const svgCode = node.value.trim();

//                 // 使用提供的 renderSvg 函数生成图片
//                 const base64Image = await renderSvg(svgCode, height, width);

//                 // 转换为图片节点
//                 const imageNode: ImageNode = {
//                     type: 'image',
//                     url: base64Image.startsWith('data:') ? base64Image : `data:image/svg+xml;base64,${base64Image}`,
//                     alt: altText,
//                     position: node.position,
//                 };

//                 // 替换原始节点
//                 Object.assign(node, imageNode);
//                 console.log(node)
//             } catch (error) {
//                 if (error instanceof Error) {
//                     file.message(`渲染 SVG 图像失败: ${error.message}`, node);
//                 } else {
//                     file.message(`渲染 SVG 图像失败: 未知错误`, node);
//                 }
//             }
//         }
//     };
// }


import { visit } from 'unist-util-visit';
import type { Node } from 'unist';
import { VFile } from 'vfile';

/**
 * 代码节点类型
 */
interface CodeNode extends Node {
    type: 'code';
    lang?: string;
    value: string;
    meta?: string;
}

/**
 * HTML 节点类型
 */
interface HtmlNode extends Node {
    type: 'html';
    value: string;
}

/**
 * 插件配置选项
 */
export interface RemarkSvgOptions {
    /**
     * 代码块语言标识符
     * @default 'svg'
     */
    language?: string;

    /**
     * 可选的 SVG 处理函数
     * 可用于优化、添加类名等
     */
    processSvg?: (svgCode: string) => string;
}

/**
 * 将 SVG 代码块转换为内联 SVG 的 remark 插件
 * 
 * @param options - 插件配置选项
 * @returns remark 插件函数
 */
export default function remarkSvgInline(options: RemarkSvgOptions = {}) {
    const language = options.language || 'svg';
    const processSvg = options.processSvg || ((svg) => svg);

    return function transformer(tree: Node, file: VFile) {
        // 收集所有 SVG 代码块
        const svgNodes: CodeNode[] = [];
        visit(tree, 'code', (node: CodeNode) => {
            if (node.lang === language) {
                svgNodes.push(node);
            }
        });

        // 如果没有 SVG 代码块，直接返回
        if (svgNodes.length === 0) {
            return;
        }

        // 将每个 SVG 代码块转换为内联 SVG
        for (const node of svgNodes) {
            try {
                // 获取 SVG 代码并进行处理
                const svgCode = node.value.trim();
                const processedSvg = processSvg(svgCode);

                // 创建 HTML 节点
                const htmlNode: HtmlNode = {
                    type: 'html',
                    value: processedSvg,
                    position: node.position
                };

                // 替换原始节点
                Object.assign(node, htmlNode);
            } catch (error) {
                if (error instanceof Error) {
                    file.message(`处理 SVG 失败: ${error.message}`, node);
                } else {
                    file.message(`处理 SVG 失败: 未知错误`, node);
                }
            }
        }
    };
}