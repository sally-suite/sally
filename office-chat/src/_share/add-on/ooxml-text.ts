/// <reference types="office-js" />
import { convertFlatOpcToMarkdown } from 'chat-list/utils/word-to-latex'
import { convertFlatOpcToAnchored } from 'chat-list/utils/ooxml-converter';
import image from 'chat-list/utils/image';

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
        // const content = await convertFlatOpcToAnchored(selectionData.ooxml, {
        //     imageMode: 'skip',
        //     showParagraphNumber: false
        // })
        // return content;
        const content = await convertFlatOpcToMarkdown(selectionData.ooxml, {
            imageMode: 'base64',
            onProcessImage: async ({ base64, path, mimeType, imageName }) => {
                const url = await image.set(base64);
                return url;
            }
        })
        return content;
    } catch (error) {
        console.error("处理Office内容时出错:", error);
        return selectionData.plainText;
    }
}

/**
 * 获取整个文档的文本
 */
export async function getDocumentAllText(): Promise<string> {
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

            const content = await convertFlatOpcToAnchored(ooxml.value, {
                imageMode: 'base64',
                onProcessImage: async ({ base64, path, mimeType, imageName }) => {
                    const url = await image.set(base64);
                    return url;
                }

            })
            return content;
        } catch (error) {
            console.error("处理Office内容时出错:", error);
            return selection.text;
        }
    });
}