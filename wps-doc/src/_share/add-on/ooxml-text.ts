/// <reference types="wps-jsapi-declare" />
// import {
//     DocumentSelectedText,
//     processSelectionData,
//     generateDocumentSelectedText
// } from 'chat-list/utils/ooxml-to-latex';

import { convertFlatOpcToMarkdown } from 'chat-list/utils/word-to-latex'
import { convertFlatOpcToAnchored } from 'chat-list/utils/ooxml-converter';
import image from 'chat-list/utils/image';

export interface SelectionData {
    isEmpty: boolean;
    plainText: string;
    ooxml: string;
}


/**
 * 获取WPS选择数据
 */
async function getWPSSelectionData(range?: { start: number, end: number }): Promise<SelectionData> {
    try {
        // 获取WPS选中的内容
        const app = wps.WpsApplication();
        const selection = app.Selection;

        // 优先使用调用方传入的固定选区范围，避免多次读取 Selection 导致的竞态
        const start = range ? range.start : selection.Start;
        const end = range ? range.end : selection.End;

        // 检查是否有选中内容
        if (start === end) {
            return {
                isEmpty: true,
                plainText: '',
                ooxml: ''
            };
        }

        // 获取选中范围
        const selectedRange = app.ActiveDocument.Range(start, end) as Wps.Range;
        const plainText = selectedRange.Text;
        const xmlContent = selectedRange.WordOpenXML;

        return {
            isEmpty: false,
            plainText: plainText,
            ooxml: xmlContent
        };
    } catch (error) {
        console.error("获取WPS选择数据时出错:", error);
        return {
            isEmpty: true,
            plainText: '',
            ooxml: ''
        };
    }
}

/**
 * 获取WPS文档选择文本
 */
export async function getDocumentSelectedText(range?: { start: number, end: number }): Promise<string | null> {
    const selectionData = await getWPSSelectionData(range);
    try {
        const content = await convertFlatOpcToMarkdown(selectionData.ooxml, {
            imageMode: 'skip',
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
    try {
        const app = wps.WpsApplication() as typeof window.Application;
        const document = app.ActiveDocument;

        // 获取选中范围
        const range = document.Content;
        const plainText = range.Text;
        const xmlContent = range.WordOpenXML;

        try {
            // skip 模式：图片默认输出 ![imageN](placeholder) 占位符，不做任何图片处理；
            // includeImages 为 true 时通过 onProcessImage 把图片保存到项目文件夹并返回路径
            const content = await convertFlatOpcToAnchored(xmlContent, {
                imageMode: 'skip',
                includeTableParagraphs: false,
                ...(includeImages ? {
                    onProcessImage: async (img: { base64: string, imageName: string }) => {
                        const path = await image.set(img.base64);
                        return `![${img.imageName}](${path})`;
                    }
                } : {})
            })
            return content;
        } catch (error) {
            console.error("处理Office内容时出错:", error);
            return plainText;
        }
    } catch (error) {
        console.error("获取WPS选择数据时出错:", error);
        return ""
    }
}