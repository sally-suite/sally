/// <reference types="wps-jsapi-declare" />
import { 
    SelectionData, 
    DocumentSelectedText, 
    processSelectionData, 
    generateDocumentSelectedText 
} from 'chat-list/utils/ooxml-to-latex';

/**
 * 获取WPS选择数据
 */
async function getWPSSelectionData(): Promise<SelectionData> {
    try {
        // 获取WPS选中的内容
        const app = wps.WpsApplication();
        const selection = app.Selection;
        
        // 检查是否有选中内容
        if (selection.Start === selection.End) {
            return {
                isEmpty: true,
                plainText: '',
                ooxml: ''
            };
        }

        // 获取选中范围
        const range = app.ActiveDocument.Range(selection.Start, selection.End) as Wps.Range;
        const plainText = range.Text;
        const xmlContent = range.WordOpenXML;
        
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
export async function getDocumentSelectedText(): Promise<DocumentSelectedText | null> {
    try {
        const selectionData = await getWPSSelectionData();
        const content = processSelectionData(selectionData);
        return generateDocumentSelectedText(content);
    } catch (error) {
        console.error("处理WPS内容时出错:", error);
        return null;
    }
}