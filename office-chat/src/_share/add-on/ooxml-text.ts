/// <reference types="office-js" />
import { convertFlatOpcToMarkdown } from 'chat-list/utils/word-to-latex'
import { convertFlatOpcToAnchored } from 'chat-list/utils/ooxml-converter';
import imageCache from 'chat-list/utils/image';

export interface SelectionData {
    isEmpty: boolean;
    plainText: string;
    ooxml: string;
}

/**
 * 获取Office选择数据
 */
async function getOfficeSelectionData(): Promise<SelectionData> {
    return await Word.run(async (context) => {
        const selection = context.document.getSelection();
        selection.load(['isEmpty', 'text']);
        await context.sync();

        if (selection.isEmpty) {
            return {
                isEmpty: true,
                plainText: '',
                ooxml: ''
            };
        }

        const ooxml = selection.getOoxml();
        await context.sync();
        return {
            isEmpty: false,
            plainText: selection.text,
            ooxml: ooxml.value
        };
    });
}

/**
 * 获取Office文档选择文本
 */
export async function getDocumentSelectedText(): Promise<string | null> {
    const selectionData = await getOfficeSelectionData();
    try {
        // skip 模式：图片输出 ![imageN](placeholder) 占位符，不做任何图片处理
        const content = await convertFlatOpcToMarkdown(selectionData.ooxml, {
            imageMode: 'skip'
        })
        return content;
    } catch (error) {
        console.error("处理Office内容时出错:", error);
        return selectionData.plainText;
    }
}

/**
 * 获取整个文档的文本
 * @param options.includeImages 为 true 时，将文档中的图片提取保存到
 *        项目文件夹（虚拟文件系统），正文中以 `![imageN](文件路径)` 形式
 *        返回路径，供后续工具读取。默认 false，仅输出图片占位符。
 */
export async function getDocumentAllText(options: { includeImages?: boolean } = {}): Promise<string> {
    const { includeImages = false } = options;
    return await Word.run(async (context) => {
        const selection = context.document.body;
        selection.load(['text']);
        await context.sync();

        if (selection.text.length === 0) {
            return "";
        }

        try {
            const ooxml = selection.getOoxml();

            await context.sync();

            // skip 模式：图片默认输出 ![imageN](placeholder) 占位符，不做任何图片处理；
            // includeImages 为 true 时通过 onProcessImage 把图片保存到项目文件夹并返回路径
            const content = await convertFlatOpcToAnchored(ooxml.value, {
                imageMode: 'skip',
                ...(includeImages ? {
                    onProcessImage: async (img: { base64: string, imageName: string }) => {
                        const path = await imageCache.set(img.base64);
                        return `![${img.imageName}](${path})`;
                    }
                } : {})
            })
            return content;
        } catch (error) {
            console.error("处理Office内容时出错:", error);
            return selection.text;
        }
    });
}