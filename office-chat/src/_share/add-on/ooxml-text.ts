/// <reference types="office-js" />
import {
    SelectionData,
    DocumentSelectedText,
    processSelectionData,
    generateDocumentSelectedText
} from 'chat-list/utils/ooxml-to-latex';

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
export async function getDocumentSelectedText(): Promise<DocumentSelectedText | null> {
    try {
        const selectionData = await getOfficeSelectionData();
        const content = processSelectionData(selectionData);
        return generateDocumentSelectedText(content);
    } catch (error) {
        console.error("处理Office内容时出错:", error);
        return null;
    }
}