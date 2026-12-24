import { visit } from 'unist-util-visit';
import type { Node } from 'unist';
import { VFile } from 'vfile';

/**
 * ECharts 配置对象类型
 */
export type EChartConfig = Record<string, any>;

/**
 * ECharts 主题类型
 */
export type EChartTheme = string;

/**
 * 渲染 ECharts 的函数类型
 * @param config - ECharts 配置对象
 * @param theme - ECharts 主题
 * @returns 返回 base64 编码的图片数据
 */
export type RenderEchartFn = (config: EChartConfig, theme: EChartTheme) => Promise<string>;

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
 * 图片节点类型
 */
interface ImageNode extends Node {
    type: 'image';
    url: string;
    alt?: string;
    title?: string;
    /** 供 remark-rehype 把自定义属性写入 <img> 标签（如 width/height） */
    data?: {
        hProperties?: Record<string, string | number | undefined>;
    };
}

/**
 * 插件配置选项
 */
export interface RemarkEchartOptions {
    /**
     * 渲染 ECharts 的函数，接收 (config, theme) 返回 base64 图片数据
     */
    renderEchart: RenderEchartFn;

    /**
     * 使用的 ECharts 主题
     * @default 'default'
     */
    theme?: EChartTheme;

    /**
     * 代码块语言标识符
     * @default 'echart'
     */
    language?: string;
}

export const parseChartOption = (script: string) => {
    try {
        if (!script) {
            return null;
        }

        // 清理script内容，移除可能的代码块标记
        let cleanScript = script.trim();

        // 如果script以```开头，移除代码块标记
        if (cleanScript.startsWith('```')) {
            cleanScript = cleanScript.replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '');
        }

        let chartConfig;

        // 检查是否是函数格式
        if (cleanScript.includes('function') && cleanScript.includes('return')) {
            // 处理函数格式
            // 执行函数并获取返回值
            const func = new Function(cleanScript + '; return main();');
            chartConfig = func();
        } else if (cleanScript.startsWith('option=')) {
            // 处理option=格式
            cleanScript = cleanScript.substring(7); // 移除'option='前缀

            // 确保脚本是一个有效的JavaScript对象
            if (!cleanScript.startsWith('{')) {
                cleanScript = '{' + cleanScript;
            }
            if (!cleanScript.endsWith('}')) {
                cleanScript = cleanScript + '}';
            }

            chartConfig = new Function('return ' + cleanScript)();
        } else {
            // 直接作为对象处理
            if (!cleanScript.startsWith('{')) {
                cleanScript = '{' + cleanScript;
            }
            if (!cleanScript.endsWith('}')) {
                cleanScript = cleanScript + '}';
            }

            chartConfig = JSON.parse(cleanScript);
        }

        // 验证配置对象是否有效
        if (!chartConfig || typeof chartConfig !== 'object') {
            console.error('Invalid chart configuration');
            return null;
        }
        // 排除title
        return chartConfig;
    } catch (error) {
        console.error('Error parsing chart config:', error);
        return null;
    }
};

/**
 * 将 ECharts 代码块转换为图片的 remark 插件
 * 浏览器版本 - 不依赖文件系统
 * 
 * @param options - 插件配置选项
 * @returns remark 插件函数
 */
export default function remarkEchart(options: RemarkEchartOptions) {
    if (!options.renderEchart) {
        throw new Error('renderEchart 函数是必需的');
    }

    const renderEchart = options.renderEchart;
    const theme = options.theme || 'default';
    const language = options.language || 'echart';

    return async function transformer(tree: Node, file: VFile) {
        // 收集所有 ECharts 代码块
        const echartNodes: CodeNode[] = [];
        visit(tree, 'code', (node: CodeNode) => {
            console.log(node)
            if (node.lang === language) {
                echartNodes.push(node);
            }
        });

        // 如果没有 ECharts 代码块，直接返回
        if (echartNodes.length === 0) {
            return;
        }

        // 为每个 ECharts 代码块生成图片
        for (const node of echartNodes) {
            try {
                // 获取并解析 ECharts 配置
                const echartCode = node.value.trim();
                let config: EChartConfig;

                try {
                    // 尝试将代码作为 JSON 解析
                    config = parseChartOption(echartCode);
                } catch (e) {
                    // 如果不是有效的 JSON，尝试将代码作为 JS 对象解析
                    // 使用 Function 构造函数代替 eval，更安全
                    config = new Function(`return ${echartCode}`)();

                }

                // 使用提供的 renderEchart 函数生成图片
                const base64Image = await renderEchart({
                    ...config,
                    title: null
                }, theme);

                // 转换为图片节点
                // 关键：必须把渲染容器的宽高写入 hProperties，否则 <img> 标签没有 width/height 属性，
                // 下游（html-to-plan -> ooxml-executor）会退回到 100px 兜底，导致图表在 Word 里被缩得很小。
                // 默认值与 renderEChart 的容器默认值保持一致（600x400）。
                const imgWidth = parseInt(String(config.width ?? ''), 10) || 600;
                const imgHeight = parseInt(String(config.height ?? ''), 10) || 400;
                const imageNode: ImageNode = {
                    type: 'image',
                    url: base64Image.startsWith('data:') ? base64Image : `data:image/png;base64,${base64Image}`,
                    alt: config.title?.text || 'none',
                    position: node.position,
                    data: {
                        hProperties: {
                            width: String(imgWidth),
                            height: String(imgHeight),
                        }
                    }
                };

                // 替换原始节点
                Object.assign(node, imageNode);
            } catch (error) {
                if (error instanceof Error) {
                    file.message(`渲染 ECharts 图表失败: ${error.message}`, node);
                } else {
                    file.message(`渲染 ECharts 图表失败: 未知错误`, node);
                }
            }
        }
    };
}